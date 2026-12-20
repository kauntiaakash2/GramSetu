"""Order-scoped capacity reservations and private coordinator estimates."""

import hashlib
import json
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import Header, HTTPException, Request
from pydantic import Field
from sqlalchemy import func, select, text
from sqlalchemy.dialects.postgresql import insert

from .db import (
    audit,
    availability,
    commitments,
    costs,
    estimates,
    farmers,
    operations,
    orders,
    products,
    trader_quotes,
)
from .economics import (
    Grams,
    Positive,
    Projection,
    Scenario,
    Strict,
    calculate,
    distribute,
)
from .procurement import Status, get_order, membership, replay, today


class Line(Strict):
    farmer_id: UUID
    grams: Grams = Field(alias="available_g")


class Edit(Strict):
    expected_version: Positive
    snapshot: str = Field(min_length=64, max_length=64)
    lines: list[Line] = Field(max_length=1000)


class CommitmentLine(Line):
    grams: Grams = Field(alias="committed_g")


class Reserve(Edit):
    lines: list[CommitmentLine] = Field(max_length=1000)
    finalize: bool = False


class EstimateInput(Strict):
    expected_version: Positive
    scenario: Scenario


class Register(Strict):
    display_name: str = Field(min_length=1, max_length=120)


class FarmerCreated(Strict):
    id: UUID
    display_name: str


class Stock(Strict):
    farmer_id: UUID
    display_name: str
    eligible: bool
    available_g: int
    reserved_elsewhere_g: int
    capacity_g: int
    committed_g: int
    proposed_g: int
    stock_version: int


class Inventory(Strict):
    snapshot: str
    version: int
    shortage_g: int
    rows: list[Stock]


class Progress(Strict):
    requested_g: int
    committed_g: int
    status: Status
    version: int


class Receipt(Strict):
    id: UUID
    version: int
    status: Status


class EstimateReceipt(Receipt):
    result: Projection


class SavedEstimate(Strict):
    version: int
    scenario: Scenario | None
    result: Projection | None


def stock_lock(db, o):
    # All writers take the scoped order row first, then the same commodity/grade lock.
    db.execute(
        text("select pg_advisory_xact_lock(hashtextextended(:bucket,1))"),
        {"bucket": f"{o['fpo_id']}/{o['product_id']}/{o['grade']}"},
    )


def current(db, order_id):
    return dict(
        db.execute(
            select(commitments.c.farmer_id, commitments.c.committed_g).where(
                commitments.c.order_id == order_id
            )
        ).all()
    )


def inventory(db, o):
    lots = availability
    capacity = (
        select(
            farmers.c.id,
            farmers.c.display_name,
            farmers.c.active,
            lots.c.available_g,
            lots.c.version,
        )
        .outerjoin(
            lots,
            (lots.c.farmer_id == farmers.c.id)
            & (lots.c.product_id == o["product_id"])
            & (lots.c.grade == o["grade"]),
        )
        .where(farmers.c.fpo_id == o["fpo_id"])
        .order_by(farmers.c.id)
    )
    reserved = dict(
        db.execute(
            select(commitments.c.farmer_id, func.sum(commitments.c.committed_g))
            .join(orders)
            .where(
                orders.c.fpo_id == o["fpo_id"],
                orders.c.product_id == o["product_id"],
                orders.c.grade == o["grade"],
                orders.c.id != o["id"],
            )
            .group_by(commitments.c.farmer_id)
        ).all()
    )
    owned = current(db, o["id"])
    rows = []
    for fid, name, active, total, version in db.execute(capacity):
        other = int(reserved.get(fid, 0))
        rows.append(
            {
                "farmer_id": str(fid),
                "display_name": name,
                "eligible": active,
                "available_g": total or 0,
                "reserved_elsewhere_g": other,
                "capacity_g": max(0, (total or 0) - other) if active else 0,
                "committed_g": owned.get(fid, 0),
                "stock_version": version or 0,
            }
        )
    snapshot = hashlib.sha256(
        json.dumps([str(o["id"]), o["version"], rows], sort_keys=True).encode()
    ).hexdigest()
    weights = {r["farmer_id"]: r["capacity_g"] for r in rows}
    target = min(sum(weights.values()), o["requested_g"])
    proposed = distribute(target, weights)
    for row in rows:
        row["proposed_g"] = proposed[row["farmer_id"]]
    return {
        "snapshot": snapshot,
        "version": o["version"],
        "rows": rows,
        "shortage_g": o["requested_g"] - target,
    }


def projection(db, o, scenario):
    if scenario.quote and scenario.quote.product_id != o["product_id"]:
        if not db.scalar(
            select(products.c.id).where(products.c.id == scenario.quote.product_id)
        ):
            raise HTTPException(422)
    try:
        return calculate(o, scenario, current(db, o["id"]), today())
    except ValueError as exc:
        raise HTTPException(422) from exc


def latest_scenario(db, order_id):
    row = (
        db.execute(
            select(estimates)
            .where(estimates.c.order_id == order_id)
            .order_by(estimates.c.order_version.desc())
            .limit(1)
        )
        .mappings()
        .first()
    )
    if not row:
        return None
    entries = (
        db.execute(
            select(costs.c.category, costs.c.borne_by, costs.c.amount_paise)
            .where(costs.c.estimate_id == row["id"])
            .order_by(costs.c.category, costs.c.borne_by)
        )
        .mappings()
        .all()
    )
    quote = (
        db.execute(
            select(trader_quotes).where(trader_quotes.c.estimate_id == row["id"])
        )
        .mappings()
        .first()
    )
    return Scenario(
        rejected_g=row["rejected_g"],
        salvage_paise=row["salvage_paise"],
        salvage_note=row["salvage_note"],
        costs=entries,
        quote={k: v for k, v in quote.items() if k not in ("estimate_id", "order_id")}
        if quote
        else None,
    )


def record(db, o, user, m, key, digest, request, action, status, detail):
    version = o["version"] + 1
    db.execute(
        orders.update()
        .where(orders.c.id == o["id"])
        .values(status=status, version=version, updated_at=datetime.now(UTC))
    )
    db.execute(
        audit.insert().values(
            id=uuid4(),
            actor=user,
            org_id=m.org_id,
            entity_id=o["id"],
            action=action,
            reason="",
            safe_diff={
                "previous": o["status"],
                "result": status,
                "version": version,
                "request_id": request.state.rid,
                **detail,
            },
        )
    )
    answer = {"id": str(o["id"]), "version": version, "status": status}
    db.execute(
        operations.insert().values(
            actor_id=user, operation_id=key, payload_hash=digest, response=answer
        )
    )
    return answer


def install(router, engine, Actor, Writer):
    Key = Annotated[UUID, Header(alias="Idempotency-Key")]
    Org = Annotated[UUID | None, Header(alias="X-Organization-ID")]

    def private(db, user, org, oid, lock=False):
        m = membership(db, user, org)
        if m.role != "coordinator":
            raise HTTPException(403)
        o = get_order(db, m, oid, lock=lock)
        return m, o

    def eligible(o):
        if o["status"] not in ("CONFIRMED", "ALLOCATED"):
            raise HTTPException(409)

    @router.post("/farmers", status_code=201, response_model=FarmerCreated)
    def register(
        body: Register, user: Writer, key: Key, request: Request, org: Org = None
    ):
        with engine.begin() as db:
            m = membership(db, user, org)
            if m.role != "coordinator":
                raise HTTPException(403)
            digest, prior = replay(db, user, key, f"farmer/{m.org_id}", body)
            if prior:
                return prior
            name = body.display_name.strip()
            if not name:
                raise HTTPException(422)
            fid = uuid4()
            answer = {"id": str(fid), "display_name": name}
            db.execute(
                farmers.insert().values(
                    id=fid, fpo_id=m.org_id, display_name=name, active=True
                )
            )
            db.execute(
                audit.insert().values(
                    id=uuid4(),
                    actor=user,
                    org_id=m.org_id,
                    entity_id=fid,
                    action="farmer_registered",
                    reason="",
                    safe_diff={"request_id": request.state.rid},
                )
            )
            db.execute(
                operations.insert().values(
                    actor_id=user,
                    operation_id=key,
                    payload_hash=digest,
                    response=answer,
                )
            )
            return answer

    @router.get("/orders/{oid}/allocation/progress", response_model=Progress)
    def progress(oid: UUID, user: Actor, org: Org = None):
        with engine.begin() as db:
            db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"))
            o = get_order(db, membership(db, user, org), oid)
            total = db.scalar(
                select(func.coalesce(func.sum(commitments.c.committed_g), 0)).where(
                    commitments.c.order_id == oid
                )
            )
            return {
                "committed_g": int(total),
                "requested_g": o["requested_g"],
                "version": o["version"],
                "status": o["status"],
            }

    @router.get("/orders/{oid}/allocation", response_model=Inventory)
    def read(oid: UUID, user: Actor, org: Org = None):
        with engine.begin() as db:
            db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"))
            _, o = private(db, user, org, oid)
            eligible(o)
            return inventory(db, o)

    def edit(mode, oid, body, user, key, request, org):
        with engine.begin() as db:
            m, o = private(db, user, org, oid, True)
            digest, prior = replay(db, user, key, f"{mode}/{oid}/{m.org_id}", body)
            if prior:
                return prior
            eligible(o)
            stock_lock(db, o)
            state = inventory(db, o)
            if (
                body.expected_version != o["version"]
                or body.snapshot != state["snapshot"]
            ):
                raise HTTPException(409)
            by_id = {UUID(r["farmer_id"]): r for r in state["rows"]}
            wanted = {line.farmer_id: line.grams for line in body.lines}
            if len(wanted) != len(body.lines) or not wanted.keys() <= by_id.keys():
                raise HTTPException(422)
            status = o["status"]
            old = current(db, oid)
            if mode == "availability":
                for fid, total in sorted(wanted.items()):
                    r = by_id[fid]
                    if total < r["reserved_elsewhere_g"] + r["committed_g"]:
                        raise HTTPException(409)
                    db.execute(
                        insert(availability)
                        .values(
                            farmer_id=fid,
                            product_id=o["product_id"],
                            grade=o["grade"],
                            available_g=total,
                        )
                        .on_conflict_do_update(
                            index_elements=["farmer_id", "product_id", "grade"],
                            set_={
                                "available_g": total,
                                "version": availability.c.version + 1,
                            },
                        )
                    )
                details = {
                    "previous_g": {
                        str(fid): by_id[fid]["available_g"] for fid in wanted
                    },
                    "new_g": {str(k): v for k, v in wanted.items()},
                }
            else:
                total = sum(wanted.values())
                if total > o["requested_g"] or any(
                    v > by_id[k]["capacity_g"] for k, v in wanted.items()
                ):
                    raise HTTPException(409)
                if body.finalize and total != o["requested_g"]:
                    raise HTTPException(409)
                status = "ALLOCATED" if body.finalize else "CONFIRMED"
                db.execute(commitments.delete().where(commitments.c.order_id == oid))
                if total:
                    db.execute(
                        commitments.insert(),
                        [
                            {"order_id": oid, "farmer_id": k, "committed_g": v}
                            for k, v in sorted(wanted.items())
                            if v
                        ],
                    )
                changed = [
                    k
                    for k in old.keys() | wanted.keys()
                    if old.get(k, 0) != wanted.get(k, 0)
                ]
                if changed:
                    db.execute(
                        availability.update()
                        .where(
                            availability.c.product_id == o["product_id"],
                            availability.c.grade == o["grade"],
                            availability.c.farmer_id.in_(changed),
                        )
                        .values(version=availability.c.version + 1)
                    )
                details = {
                    "previous_g": {str(k): v for k, v in old.items()},
                    "new_g": {str(k): v for k, v in wanted.items() if v},
                }
            return record(db, o, user, m, key, digest, request, mode, status, details)

    @router.put("/orders/{oid}/availability", response_model=Receipt)
    def capacity(
        oid: UUID, body: Edit, user: Writer, key: Key, request: Request, org: Org = None
    ):
        return edit("availability", oid, body, user, key, request, org)

    @router.put("/orders/{oid}/commitments", response_model=Receipt)
    def reserve(
        oid: UUID,
        body: Reserve,
        user: Writer,
        key: Key,
        request: Request,
        org: Org = None,
    ):
        return edit("commitments", oid, body, user, key, request, org)

    @router.get("/orders/{oid}/estimate", response_model=SavedEstimate)
    def read_estimate(oid: UUID, user: Actor, org: Org = None):
        with engine.begin() as db:
            db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"))
            _, o = private(db, user, org, oid)
            eligible(o)
            s = latest_scenario(db, oid)
            return {
                "version": o["version"],
                "scenario": s,
                "result": projection(db, o, s) if s else None,
            }

    @router.post("/orders/{oid}/estimate/preview", response_model=Projection)
    def preview(oid: UUID, body: EstimateInput, user: Actor, org: Org = None):
        with engine.begin() as db:
            db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"))
            _, o = private(db, user, org, oid)
            eligible(o)
            if body.expected_version != o["version"]:
                raise HTTPException(409)
            return projection(db, o, body.scenario)

    @router.post("/orders/{oid}/estimate", response_model=EstimateReceipt)
    def estimate(
        oid: UUID,
        body: EstimateInput,
        user: Writer,
        key: Key,
        request: Request,
        org: Org = None,
    ):
        with engine.begin() as db:
            m, o = private(db, user, org, oid, True)
            digest, prior = replay(db, user, key, f"estimate/{oid}/{m.org_id}", body)
            if prior:
                return prior
            eligible(o)
            if body.expected_version != o["version"]:
                raise HTTPException(409)
            scenario = body.scenario
            result = projection(db, o, scenario)
            eid = uuid4()
            db.execute(
                estimates.insert().values(
                    id=eid,
                    order_id=oid,
                    order_version=o["version"] + 1,
                    rejected_g=scenario.rejected_g,
                    salvage_paise=scenario.salvage_paise,
                    salvage_note=scenario.salvage_note,
                    recorded_by=user,
                )
            )
            for cost in scenario.costs:
                db.execute(
                    costs.insert().values(
                        id=uuid4(),
                        estimate_id=eid,
                        order_id=oid,
                        **cost.model_dump(),
                        estimated_or_actual="estimated",
                        status="estimated",
                        recorded_by=user,
                    )
                )
            if scenario.quote:
                db.execute(
                    trader_quotes.insert().values(
                        estimate_id=eid, order_id=oid, **scenario.quote.model_dump()
                    )
                )
            answer = record(
                db,
                o,
                user,
                m,
                key,
                digest,
                request,
                "estimate",
                o["status"],
                {"estimate_id": str(eid)},
            )
            answer["result"] = result
            db.execute(
                operations.update()
                .where(operations.c.actor_id == user, operations.c.operation_id == key)
                .values(response=answer)
            )
            return answer
