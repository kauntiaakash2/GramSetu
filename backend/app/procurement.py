"""Participant-scoped procurement contracts and transactional command handlers."""

import hashlib
import json
from collections import Counter, deque
from datetime import UTC, date, datetime
from threading import Lock
from time import monotonic
from typing import Annotated, Literal
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)
from sqlalchemy import func, select, text

from .db import (
    audit,
    commitments,
    memberships,
    operations,
    orders,
    organizations,
    products,
    suppliers,
)

Status = Literal["REQUESTED", "CONFIRMED", "ALLOCATED", "CANCELLED"]
PositiveVersion = Annotated[int, Field(strict=True, gt=0)]
Destination = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
]
Reason = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=3, max_length=500)
]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Terms(Input):
    fpo_id: UUID
    product_id: UUID
    grade: str = Field(min_length=1, max_length=32)
    requested_g: int = Field(strict=True, ge=1, le=1_000_000_000)
    price_paise_per_kg: int = Field(strict=True, ge=1, le=100_000_000)
    currency: Literal["INR"]
    delivery_due: date
    destination: Destination
    payment_terms: Literal["BY_DUE_DATE"]
    payment_due: date

    @field_validator("delivery_due", "payment_due", mode="before")
    @classmethod
    def calendar_date(cls, value):
        if type(value) is date:
            return value
        if (
            not isinstance(value, str)
            or len(value) != 10
            or date.fromisoformat(value).isoformat() != value
        ):
            raise ValueError("Expected an ISO calendar date")
        return value

    @model_validator(mode="after")
    def chronological(self):
        if self.payment_due < self.delivery_due:
            raise ValueError("Payment due before delivery")
        return self


class Confirm(Input):
    expected_version: PositiveVersion
    terms_version: PositiveVersion


class End(Input):
    expected_version: PositiveVersion
    reason: Reason


class Product(BaseModel):
    id: UUID
    name: str
    name_hi: str
    unit: Literal["kg"]
    grades: list[str]


class Supplier(BaseModel):
    id: UUID
    name: str


class Order(Terms):
    model_config = ConfigDict(extra="ignore")
    id: UUID
    reference: str
    buyer_org_id: UUID
    commodity: str
    status: Status
    version: int
    terms_version: int
    gross_paise: int
    created_by: UUID
    created_at: datetime
    updated_at: datetime
    confirmed_by: UUID | None
    confirmed_at: datetime | None
    reason: str | None


class Page(BaseModel):
    items: list[Order]
    total: int


class Totals(BaseModel):
    status: Status
    count: int
    requested_g: str
    gross_paise: str


class Change(BaseModel):
    previous: Status | None
    result: Status
    version: int
    request_id: UUID


class Event(BaseModel):
    actor: UUID
    org_id: UUID
    action: str
    reason: str
    safe_diff: Change
    created_at: datetime


def today():
    return datetime.now(ZoneInfo("Asia/Kolkata")).date()


def membership(db, user, org):
    stmt = (
        select(memberships.c.org_id, memberships.c.role, organizations.c.type)
        .join(organizations)
        .where(memberships.c.user_id == user)
    )
    if org:
        stmt = stmt.where(memberships.c.org_id == org)
    rows = db.execute(stmt.with_for_update(read=True)).all()
    if not rows:
        raise HTTPException(403)
    if len(rows) != 1:
        raise HTTPException(422)
    member = rows[0]
    if (member.role, member.type) not in (("buyer", "BUYER"), ("coordinator", "FPO")):
        raise HTTPException(403)
    return member


def scope(member):
    return (
        orders.c.buyer_org_id if member.role == "buyer" else orders.c.fpo_id
    ) == member.org_id


def get_order(db, member, order_id, lock=False):
    stmt = select(orders).where(scope(member), orders.c.id == order_id)
    row = db.execute(stmt.with_for_update() if lock else stmt).mappings().first()
    if row is None:
        raise HTTPException(404)
    return row


def replay(db, user, key, intent, body):
    digest = hashlib.sha256(
        json.dumps([intent, body.model_dump(mode="json")], sort_keys=True).encode()
    ).hexdigest()
    db.execute(
        text("select pg_advisory_xact_lock(hashtextextended(:key,0))"),
        {"key": f"{user}/{key}"},
    )
    prior = (
        db.execute(select(operations).filter_by(actor_id=user, operation_id=key))
        .mappings()
        .first()
    )
    if prior and prior["payload_hash"] != digest:
        raise HTTPException(409)
    return digest, prior["response"] if prior else None


def finish(db, row, user, member, key, digest, action, old, request):
    result = Order.model_validate(row).model_dump(mode="json")
    db.execute(
        audit.insert().values(
            id=uuid4(),
            actor=user,
            org_id=member.org_id,
            entity_id=row["id"],
            action=action,
            reason=row["reason"] or "",
            safe_diff={
                "previous": old,
                "result": row["status"],
                "version": row["version"],
                "request_id": request.state.rid,
            },
        )
    )
    db.execute(
        operations.insert().values(
            actor_id=user, operation_id=key, payload_hash=digest, response=result
        )
    )
    return result


def order_router(engine, actor):
    router = APIRouter(tags=["Procurement"])
    Actor = Annotated[UUID, Depends(actor)]
    Org = Annotated[UUID | None, Header(alias="X-Organization-ID")]
    Key = Annotated[UUID, Header(alias="Idempotency-Key")]
    Limit = Annotated[int, Query(ge=1, le=100)]
    Offset = Annotated[int, Query(ge=0)]

    recent: deque[tuple[float, UUID]] = deque()
    attempts: Counter[UUID] = Counter()
    rate_lock = Lock()

    def mutation_actor(user: Actor):
        with rate_lock:
            now = monotonic()
            while recent and recent[0][0] <= now - 60:
                _, expired = recent.popleft()
                attempts[expired] -= 1
                if attempts[expired] == 0:
                    del attempts[expired]
            if attempts[user] >= 120:
                raise HTTPException(429)
            recent.append((now, user))
            attempts[user] += 1
        return user

    Writer = Annotated[UUID, Depends(mutation_actor)]

    @router.get("/products", response_model=list[Product])
    def catalogue(user: Actor, org: Org = None, limit: Limit = 50, offset: Offset = 0):
        with engine.begin() as db:
            membership(db, user, org)
            return (
                db.execute(
                    select(products)
                    .where(products.c.active)
                    .order_by(products.c.name, products.c.id)
                    .offset(offset)
                    .limit(limit)
                )
                .mappings()
                .all()
            )

    @router.get("/suppliers", response_model=list[Supplier])
    def eligible(user: Actor, org: Org = None, limit: Limit = 50, offset: Offset = 0):
        with engine.begin() as db:
            m = membership(db, user, org)
            if m.role != "buyer":
                raise HTTPException(403)
            return (
                db.execute(
                    select(organizations.c.id, organizations.c.name)
                    .join(suppliers, suppliers.c.fpo_id == organizations.c.id)
                    .where(
                        suppliers.c.buyer_org_id == m.org_id,
                        organizations.c.type == "FPO",
                    )
                    .order_by(organizations.c.name, organizations.c.id)
                    .offset(offset)
                    .limit(limit)
                )
                .mappings()
                .all()
            )

    @router.post("/orders", response_model=Order, status_code=201)
    def submit(body: Terms, request: Request, user: Writer, key: Key, org: Org = None):
        with engine.begin() as db:
            m = membership(db, user, org)
            if m.role != "buyer":
                raise HTTPException(403)
            digest, prior = replay(db, user, key, f"submit/{m.org_id}", body)
            if prior:
                return prior
            supplier = db.scalar(
                select(suppliers.c.fpo_id)
                .join(organizations, organizations.c.id == suppliers.c.fpo_id)
                .where(
                    suppliers.c.buyer_org_id == m.org_id,
                    suppliers.c.fpo_id == body.fpo_id,
                    organizations.c.type == "FPO",
                )
                .with_for_update(read=True)
            )
            if not supplier:
                raise HTTPException(422)
            product = (
                db.execute(
                    select(products)
                    .where(products.c.id == body.product_id, products.c.active)
                    .with_for_update(read=True)
                )
                .mappings()
                .first()
            )
            if (
                not product
                or body.grade not in product["grades"]
                or body.delivery_due <= today()
            ):
                raise HTTPException(422)
            row = (
                db.execute(
                    orders.insert()
                    .values(
                        **body.model_dump(),
                        id=uuid4(),
                        reference=text("'GS-' || nextval('order_reference_seq')"),
                        buyer_org_id=m.org_id,
                        commodity=product["name"],
                        status="REQUESTED",
                        terms_version=1,
                        created_by=user,
                    )
                    .returning(orders)
                )
                .mappings()
                .one()
            )
            return finish(db, row, user, m, key, digest, "submitted", None, request)

    @router.get("/orders", response_model=Page)
    def listing(
        user: Actor,
        org: Org = None,
        status: Status | None = None,
        limit: Limit = 20,
        offset: Offset = 0,
    ):
        with engine.begin() as db:
            db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"))
            m = membership(db, user, org)
            filters = [scope(m)]
            if status:
                filters.append(orders.c.status == status)
            total = db.scalar(select(func.count()).select_from(orders).where(*filters))
            items = (
                db.execute(
                    select(orders)
                    .where(*filters)
                    .order_by(orders.c.created_at.desc(), orders.c.id.desc())
                    .limit(limit)
                    .offset(offset)
                )
                .mappings()
                .all()
            )
            return {"items": items, "total": total}

    @router.get("/orders/summary", response_model=list[Totals])
    def summary(user: Actor, org: Org = None):
        with engine.begin() as db:
            m = membership(db, user, org)
            rows = db.execute(
                select(
                    orders.c.status,
                    func.count(),
                    func.sum(orders.c.requested_g),
                    func.sum(orders.c.gross_paise),
                )
                .where(scope(m))
                .group_by(orders.c.status)
                .order_by(orders.c.status)
            )
            return [
                Totals(
                    status=status,
                    count=count,
                    requested_g=str(qty),
                    gross_paise=str(gross),
                )
                for status, count, qty, gross in rows
            ]

    @router.get("/orders/{order_id}", response_model=Order)
    def detail(order_id: UUID, user: Actor, org: Org = None):
        with engine.begin() as db:
            return get_order(db, membership(db, user, org), order_id)

    @router.get("/orders/{order_id}/history", response_model=list[Event])
    def history(
        order_id: UUID,
        user: Actor,
        org: Org = None,
        limit: Limit = 50,
        offset: Offset = 0,
    ):
        with engine.begin() as db:
            m = membership(db, user, org)
            get_order(db, m, order_id)
            return (
                db.execute(
                    select(audit)
                    .where(
                        audit.c.entity_id == order_id,
                        audit.c.action.not_in(["availability", "estimate"])
                        if m.role == "buyer"
                        else True,
                    )
                    .order_by(audit.c.safe_diff["version"].as_integer(), audit.c.id)
                    .limit(limit)
                    .offset(offset)
                )
                .mappings()
                .all()
            )

    def transition(action, order_id, body, request, user, key, org):
        with engine.begin() as db:
            m = membership(db, user, org)
            row = get_order(db, m, order_id, lock=True)
            if action in ("confirm", "decline") and m.role != "coordinator":
                raise HTTPException(403)
            digest, prior = replay(
                db, user, key, f"{action}/{order_id}/{m.org_id}", body
            )
            if prior:
                return prior
            if action == "cancel" and db.scalar(
                select(commitments.c.order_id)
                .where(commitments.c.order_id == order_id)
                .limit(1)
            ):
                raise HTTPException(409)
            old = row["status"]
            if row["version"] != body.expected_version or old not in (
                ("REQUESTED", "CONFIRMED") if action == "cancel" else ("REQUESTED",)
            ):
                raise HTTPException(409)
            now = datetime.now(UTC)
            changes = {"version": row["version"] + 1, "updated_at": now}
            if action == "confirm":
                if (
                    body.terms_version != row["terms_version"]
                    or row["delivery_due"] < today()
                ):
                    raise HTTPException(409)
                changes.update(status="CONFIRMED", confirmed_at=now, confirmed_by=user)
            else:
                changes.update(status="CANCELLED", reason=body.reason)
            updated = (
                db.execute(
                    orders.update()
                    .where(orders.c.id == order_id)
                    .values(**changes)
                    .returning(orders)
                )
                .mappings()
                .one()
            )
            return finish(
                db,
                updated,
                user,
                m,
                key,
                digest,
                {"confirm": "confirmed", "decline": "declined", "cancel": "cancelled"}[
                    action
                ],
                old,
                request,
            )

    @router.post("/orders/{order_id}/confirm", response_model=Order)
    def confirm(
        order_id: UUID,
        body: Confirm,
        request: Request,
        user: Writer,
        key: Key,
        org: Org = None,
    ):
        return transition("confirm", order_id, body, request, user, key, org)

    @router.post("/orders/{order_id}/decline", response_model=Order)
    def decline(
        order_id: UUID,
        body: End,
        request: Request,
        user: Writer,
        key: Key,
        org: Org = None,
    ):
        return transition("decline", order_id, body, request, user, key, org)

    @router.post("/orders/{order_id}/cancel", response_model=Order)
    def cancel(
        order_id: UUID,
        body: End,
        request: Request,
        user: Writer,
        key: Key,
        org: Org = None,
    ):
        return transition("cancel", order_id, body, request, user, key, org)

    from .allocation import install

    install(router, engine, Actor, Writer)
    return router
