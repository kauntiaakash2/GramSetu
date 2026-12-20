"""Real PostgreSQL reservations, audit invariants, and exact projection fixtures."""

from datetime import date, timedelta
from uuid import UUID, uuid4

import pytest
from app import allocation
from app.economics import Scenario, calculate, distribute
from test_procurement import BASE, auth, concurrent, create, post, terms


def scenario(rejected=0):
    today = date.today()
    return {
        "rejected_g": rejected,
        "costs": [
            {"category": c, "borne_by": p, "amount_paise": a}
            for c, p, a in [
                ("transport", "farmer", 100000),
                ("other", "farmer", 50000),
                ("handling", "buyer", 999),
                ("handling", "fpo", 400),
            ]
        ],
        "quote": {
            "product_id": terms()["product_id"],
            "grade": "A",
            "quantity_g": 500000,
            "price_paise_per_kg": 1600,
            "quoted_at": str(today - timedelta(days=1)),
            "valid_until": str(today + timedelta(days=3)),
            "payment_terms": "At collection",
        },
    }


@pytest.mark.parametrize(
    "reject,net,diff",
    [
        (0, 850000, 50000),
        (25000, 800000, 0),
        (50000, 750000, -50000),
        (450000, -50000, -850000),
    ],
)
def test_projection(reject, net, diff):
    order = terms() | {"product_id": UUID(terms()["product_id"])}
    weights = dict(enumerate([150000, 120000, 100000, 80000, 50000]))
    r = calculate(order, Scenario(**scenario(reject)), weights, date.today())
    assert r["net_paise"] == net and r["review_required"] == (net < 0)
    c = r["comparison"]
    assert c["alternative_paise"] == 800000 and c["difference_paise"] == diff
    assert int(c["advantage_percent"]["numerator"]) * 800000 == diff * 100 * int(
        c["advantage_percent"]["denominator"]
    )
    assert c["parity_rejection_g"] == 25000
    ent = [line["entitlement_paise"] for line in r["entitlements"]]
    assert sum(ent) == net
    if not reject:
        assert ent == [255000, 204000, 170000, 136000, 85000]


def test_unavailable_and_rounding():
    o = terms() | {"product_id": UUID(terms()["product_id"])}
    source = scenario()
    for q in (
        None,
        source["quote"] | {"grade": "B"},
        source["quote"] | {"quantity_g": 1},
        source["quote"] | {"valid_until": str(date.today() - timedelta(days=1))},
    ):
        assert (
            calculate(o, Scenario(**(source | {"quote": q})), {}, date.today())[
                "comparison"
            ]
            is None
        )
    assert distribute(100, {"c": 1, "b": 1, "a": 1}) == {"a": 34, "b": 33, "c": 33}


def confirmed(api):
    path = "/orders/" + create(api)["id"]
    assert (
        post(
            api,
            path + "/confirm",
            {"expected_version": 1, "terms_version": 1},
            "coordinator",
        ).status_code
        == 200
    )
    return path


def inventory(api, path):
    r = api.get(BASE + path + "/allocation", headers=auth("coordinator"))
    assert r.status_code == 200
    return r.json()


def body(state, lines=None):
    return {
        "expected_version": state["version"],
        "snapshot": state["snapshot"],
        "lines": lines
        if lines is not None
        else [
            {"farmer_id": r["farmer_id"], "grams": r["proposed_g"]}
            for r in state["rows"]
        ],
    }


def put(api, path, payload, key=None):
    field = "committed_g" if path.endswith("/commitments") else "available_g"
    payload = payload | {
        "lines": [
            {"farmer_id": v["farmer_id"], field: v["grams"]} for v in payload["lines"]
        ]
    }
    return api.put(
        BASE + path,
        json=payload,
        headers=auth("coordinator") | {"Idempotency-Key": str(key or uuid4())},
    )


def release(api, path):
    assert (
        put(api, path + "/commitments", body(inventory(api, path), [])).status_code
        == 200
    )


def test_competing_orders(api):
    a, b = confirmed(api), confirmed(api)
    proposals = [body(inventory(api, p)) for p in (a, b)]
    outcomes = concurrent(
        *(
            lambda p=p, b=b: put(api, p + "/commitments", b)
            for p, b in zip((a, b), proposals, strict=True)
        )
    )
    assert sorted(r.status_code for r in outcomes) == [200, 409]
    winner, loser = (a, b) if outcomes[0].status_code == 200 else (b, a)
    assert inventory(api, loser)["shortage_g"] == 500000
    release(api, winner)


def test_cancellation_race(api):
    p = confirmed(api)
    data = body(inventory(api, p))
    a, b = concurrent(
        lambda: put(api, p + "/commitments", data),
        lambda: post(
            api, p + "/cancel", {"expected_version": 2, "reason": "Synthetic change"}
        ),
    )
    assert sorted([a.status_code, b.status_code]) == [200, 409]
    if a.status_code == 200:
        assert (
            post(
                api,
                p + "/cancel",
                {"expected_version": 3, "reason": "Synthetic change"},
            ).status_code
            == 409
        )
        release(api, p)


def test_shortage_finalization_privacy_and_revision(api):
    p = confirmed(api)
    state = inventory(api, p)
    full = body(state)
    reduced = [
        line | {"grams": line["grams"] - 100000} if line["grams"] == 150000 else line
        for line in full["lines"]
    ]
    assert put(api, p + "/availability", body(state, reduced)).status_code == 200
    partial = inventory(api, p)
    assert partial["shortage_g"] == 100000
    assert (
        put(api, p + "/commitments", body(partial) | {"finalize": True}).status_code
        == 409
    )
    key = uuid4()
    first = put(api, p + "/commitments", body(partial), key)
    assert (
        first.status_code == 200
        and first.json() == put(api, p + "/commitments", body(partial), key).json()
    )
    assert (
        put(
            api, p + "/availability", body(inventory(api, p), full["lines"])
        ).status_code
        == 200
    )
    finalized = put(
        api, p + "/commitments", body(inventory(api, p)) | {"finalize": True}
    )
    assert finalized.status_code == 200 and finalized.json()["status"] == "ALLOCATED"
    version = finalized.json()["version"]
    data = {"scenario": scenario(), "expected_version": version}
    est = post(api, p + "/estimate", data, "coordinator")
    assert est.status_code == 200, est.text
    saved = api.get(BASE + p + "/estimate", headers=auth("coordinator")).json()
    assert (
        saved["result"] == est.json()["result"]
        and saved["result"]["net_paise"] == 850000
    )
    for suffix in ("/estimate", "/allocation"):
        for name, code in (("buyer", 403), ("admin", 403), ("coordinator-b", 404)):
            assert api.get(BASE + p + suffix, headers=auth(name)).status_code == code
    public = api.get(BASE + p + "/allocation/progress", headers=auth("buyer")).json()
    assert (
        set(public) == {"status", "requested_g", "committed_g", "version"}
        and public["committed_g"] == 500000
    )
    history = api.get(BASE + p + "/history", headers=auth("buyer")).text
    assert all(
        secret not in history
        for secret in ("estimate", "availability", full["lines"][0]["farmer_id"])
    )
    release(api, p)
    assert inventory(api, p)["version"] == version + 2


def test_atomic_rollback(api, monkeypatch):
    p = confirmed(api)
    initial = inventory(api, p)
    record = allocation.record

    def fail(*args):
        record(*args)
        raise RuntimeError("abort reservation transaction")

    with monkeypatch.context() as m:
        m.setattr(allocation, "record", fail)
        assert put(api, p + "/commitments", body(initial)).status_code == 500
    assert inventory(api, p) == initial
    assert len(api.get(BASE + p + "/history", headers=auth("coordinator")).json()) == 2


def test_farmer_registration_and_capacity_scope(api):
    name = {"display_name": "Synthetic reserve grower"}
    key = uuid4()
    r = post(api, "/farmers", name, "coordinator-b", key)
    assert r.status_code == 201
    assert post(api, "/farmers", name, "coordinator-b", key).json() == r.json()
    assert post(api, "/farmers", name, "buyer").status_code == 403
    p = confirmed(api)
    state = inventory(api, p)
    foreign = [{"farmer_id": r.json()["id"], "grams": 100}]
    assert put(api, p + "/commitments", body(state, foreign)).status_code == 422
    assert put(api, p + "/availability", body(state, foreign)).status_code == 422
    assert inventory(api, p) == state


def test_estimate_inputs_and_replay(api):
    p = confirmed(api)
    s = scenario(50000) | {
        "salvage_paise": 1000,
        "salvage_note": "Synthetic salvage quote",
    }
    req = {"scenario": s, "expected_version": 2}
    assert post(api, p + "/estimate/preview", req, "buyer").status_code == 403
    assert post(api, p + "/estimate/preview", req, "coordinator-b").status_code == 404
    for invalid in (
        {"salvage_note": " "},
        {"rejected_g": 500001},
        {"costs": s["costs"] * 2},
        {"quote": s["quote"] | {"product_id": str(uuid4())}},
    ):
        assert (
            post(
                api, p + "/estimate", req | {"scenario": s | invalid}, "coordinator"
            ).status_code
            == 422
        )
    key = uuid4()
    saved = post(api, p + "/estimate", req, "coordinator", key)
    assert saved.status_code == 200
    assert saved.json()["result"]["net_paise"] == 751000
    assert post(api, p + "/estimate", req, "coordinator", key).json() == saved.json()
    assert post(api, p + "/estimate", req, "coordinator").status_code == 409
    assert len(api.get(BASE + p + "/history", headers=auth("coordinator")).json()) == 3


def test_remainder_and_inactive_stock(api):
    from app.config import Settings
    from app.db import engine_for, farmers
    from app.security import fixture_id

    p = confirmed(api)
    engine = engine_for(Settings())
    grower = fixture_id("farmer:5")
    try:
        with engine.begin() as db:
            db.execute(
                farmers.update().where(farmers.c.id == grower).values(active=False)
            )
        snapshot = inventory(api, p)
        r = next(v for v in snapshot["rows"] if v["farmer_id"] == str(grower))
        assert (
            not r["eligible"]
            and r["proposed_g"] == 0
            and snapshot["shortage_g"] == 50000
        )
        assert (
            put(
                api,
                p + "/commitments",
                body(snapshot, [{"farmer_id": str(grower), "grams": 1}]),
            ).status_code
            == 409
        )
    finally:
        with engine.begin() as db:
            db.execute(
                farmers.update().where(farmers.c.id == grower).values(active=True)
            )
        engine.dispose()
    for total in (0, 1, 17, 37, 45):
        weights = {"c": 25, "a": 10, "b": 10}
        shares = distribute(total, weights)
        assert sum(shares.values()) == total
        assert shares == distribute(total, dict(reversed(list(weights.items()))))
        assert all(shares[k] <= w for k, w in weights.items())
