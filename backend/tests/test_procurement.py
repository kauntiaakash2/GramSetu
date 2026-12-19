"""Run on an isolated, migrated PostgreSQL database containing synthetic fixtures."""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from uuid import UUID, uuid4

import pytest
from app import procurement
from app.config import Settings
from app.db import audit, engine_for, operations, orders
from app.main import create_app
from app.security import Identity, fixture_id
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

BASE = "/api/v1"


@pytest.fixture
def api():
    settings = Settings()
    assert settings.auth_mode == "demo"
    with TestClient(create_app(settings)) as c:
        yield c


def auth(name):
    identity = Identity(Settings())
    return {"Authorization": "Bearer " + identity.login(name, identity.password(name))}


def terms():
    delivery = procurement.today() + timedelta(days=12)
    return {
        "product_id": str(fixture_id("product:tomato")),
        "fpo_id": str(fixture_id("org:village-a")),
        "grade": "A",
        "requested_g": 500000,
        "price_paise_per_kg": 2000,
        "destination": "Synthetic receiving dock",
        "payment_terms": "BY_DUE_DATE",
        "delivery_due": delivery.isoformat(),
        "payment_due": (delivery + timedelta(days=7)).isoformat(),
        "currency": "INR",
    }


def post(api, path, body, name="buyer", key=None):
    return api.post(
        BASE + path,
        json=body,
        headers=auth(name) | {"Idempotency-Key": str(key or uuid4())},
    )


def create(api, **overrides):
    response = post(api, "/orders", terms() | overrides)
    assert response.status_code == 201, response.text
    return response.json()


@pytest.mark.parametrize(
    "invalid",
    [
        {"currency": "USD"},
        {"grade": "Z"},
        {"requested_g": -1},
        {"requested_g": 1.5},
        {"price_paise_per_kg": 0},
        {"requested_g": 10**18},
        {"delivery_due": "not-a-date"},
        {"delivery_due": "2020-01-01"},
        {"payment_due": "2020-01-01"},
        {"payment_terms": "COD"},
        {"destination": " "},
        {"product_id": str(uuid4())},
        {"fpo_id": str(fixture_id("org:village-b"))},
        {"buyer_org_id": str(uuid4())},
        {"gross_paise": 3},
    ],
)
def test_invalid(api, invalid):
    assert post(api, "/orders", terms() | invalid).status_code == 422


@pytest.mark.parametrize(
    "grams,paise,total",
    [(500000, 2000, 1000000), (25, 20, 1), (24, 20, 0), (75, 20, 2)],
)
def test_exact_gross(api, grams, paise, total):
    assert (
        create(api, requested_g=grams, price_paise_per_kg=paise)["gross_paise"] == total
    )


def test_participation_and_history(api):
    o = create(api)
    path = "/orders/" + o["id"]
    for who, status in [
        ("buyer", 200),
        ("coordinator", 200),
        ("buyer-b", 404),
        ("coordinator-b", 404),
        ("admin", 403),
    ]:
        for suffix in ("", "/history"):
            assert (
                api.get(BASE + path + suffix, headers=auth(who)).status_code == status
            )
    assert api.get(BASE + path).status_code == 401
    assert (
        api.get(
            BASE + "/orders",
            headers=auth("buyer")
            | {"X-Organization-ID": str(fixture_id("org:buyer-b"))},
        ).status_code
        == 403
    )
    assert post(api, "/orders", terms(), "coordinator").status_code == 403
    for who, status in [("buyer", 403), ("coordinator-b", 404), ("admin", 403)]:
        assert (
            post(
                api, path + "/confirm", {"expected_version": 1, "terms_version": 1}, who
            ).status_code
            == status
        )
    assert (
        post(
            api,
            path + "/confirm",
            {"expected_version": 1, "terms_version": 2},
            "coordinator",
        ).status_code
        == 409
    )
    key = uuid4()
    body = {"expected_version": 1, "terms_version": 1}
    r = post(api, path + "/confirm", body, "coordinator", key)
    assert r.status_code == 200, r.text
    confirmed = r.json()
    assert all(confirmed[k] == o[k] for k in terms())
    assert confirmed["confirmed_by"] == str(fixture_id("user:coordinator"))
    assert (
        confirmed["confirmed_at"]
        and confirmed["status"] == "CONFIRMED"
        and confirmed["version"] == 2
    )
    assert post(api, path + "/confirm", body, "coordinator", key).json() == confirmed
    assert (
        post(
            api, path + "/cancel", {"expected_version": 1, "reason": "Changed delivery"}
        ).status_code
        == 409
    )
    assert (
        post(
            api, path + "/cancel", {"expected_version": 2, "reason": "Changed delivery"}
        ).json()["status"]
        == "CANCELLED"
    )
    assert (
        post(
            api,
            path + "/confirm",
            {"expected_version": 3, "terms_version": 1},
            "coordinator",
        ).status_code
        == 409
    )
    history = api.get(BASE + path + "/history", headers=auth("buyer")).json()
    assert [e["action"] for e in history] == ["submitted", "confirmed", "cancelled"]
    assert all(e["safe_diff"]["request_id"] for e in history)
    assert (
        api.patch(
            BASE + path, headers=auth("buyer"), json={"requested_g": 1}
        ).status_code
        == 405
    )


def test_scope_and_filter(api):
    b = create(api)
    before = api.get(BASE + "/orders?status=REQUESTED", headers=auth("buyer-b")).json()
    other = post(
        api,
        "/orders",
        terms() | {"fpo_id": str(fixture_id("org:village-b"))},
        "buyer-b",
    ).json()
    after = api.get(
        BASE + "/orders?status=REQUESTED&limit=1", headers=auth("coordinator-b")
    ).json()
    assert after["total"] == before["total"] + 1
    assert [r["id"] for r in after["items"]] == [other["id"]]
    assert b["id"] != other["id"]
    supplied = api.get(BASE + "/suppliers", headers=auth("buyer-b")).json()
    assert [s["id"] for s in supplied] == [other["fpo_id"]]
    totals = api.get(BASE + "/orders/summary", headers=auth("buyer-b")).json()
    assert (
        next(r for r in totals if r["status"] == "REQUESTED")["count"] == after["total"]
    )


def concurrent(*actions):
    barrier = Barrier(len(actions))

    def run(fn):
        barrier.wait(timeout=10)
        return fn()

    with ThreadPoolExecutor(len(actions)) as ex:
        return list(ex.map(run, actions))


def test_submission_replay(api):
    key = uuid4()
    body = terms()

    def send():
        return post(api, "/orders", body, key=key)

    a, b = concurrent(send, send)
    assert a.status_code == b.status_code == 201 and a.json() == b.json()
    assert post(api, "/orders", body | {"requested_g": 100}, key=key).status_code == 409
    assert (
        len(
            api.get(
                BASE + "/orders/" + a.json()["id"] + "/history", headers=auth("buyer")
            ).json()
        )
        == 1
    )


@pytest.mark.parametrize("race", ["confirm", "cancel"])
def test_race(api, race):
    path = "/orders/" + create(api)["id"]

    def confirm():
        return post(
            api,
            path + "/confirm",
            {"expected_version": 1, "terms_version": 1},
            "coordinator",
        )

    def cancel():
        return post(
            api, path + "/cancel", {"expected_version": 1, "reason": "Changed terms"}
        )

    outcomes = concurrent(confirm, confirm if race == "confirm" else cancel)
    assert sorted(r.status_code for r in outcomes) == [200, 409]
    assert (
        len(api.get(BASE + path + "/history", headers=auth("coordinator")).json()) == 2
    )


def test_database_guard(api):
    o = create(api)
    path = "/orders/" + o["id"]
    assert (
        post(
            api,
            path + "/confirm",
            {"expected_version": 1, "terms_version": 1},
            "coordinator",
        ).status_code
        == 200
    )
    engine = engine_for(Settings())
    try:
        for change in ({"requested_g": 350}, {"requested_g": -1}, {"currency": "USD"}):
            with pytest.raises(IntegrityError), engine.begin() as db:
                db.execute(
                    orders.update().where(orders.c.id == UUID(o["id"])).values(**change)
                )
    finally:
        engine.dispose()


def test_rollback(api, monkeypatch):
    engine = engine_for(Settings())

    def counts():
        with engine.connect() as db:
            return [
                db.scalar(select(func.count()).select_from(t))
                for t in (orders, audit, operations)
            ]

    original = procurement.finish

    def fail(*args):
        original(*args)
        raise RuntimeError("Synthetic transaction failure")

    try:
        before = counts()
        monkeypatch.setattr(procurement, "finish", fail)
        assert post(api, "/orders", terms()).status_code == 500
        assert counts() == before
    finally:
        engine.dispose()


def test_decline_retains_terms_and_reason(api):
    o = create(api)
    path = "/orders/" + o["id"]
    body = {"expected_version": 1, "reason": "Delivery window unavailable"}
    assert post(api, path + "/decline", body, "buyer").status_code == 403
    assert (
        post(api, path + "/decline", body | {"reason": " "}, "coordinator").status_code
        == 422
    )
    declined = post(api, path + "/decline", body, "coordinator").json()
    assert declined["status"] == "CANCELLED" and declined["reason"] == body["reason"]
    assert declined["confirmed_at"] is None and declined["version"] == 2
    assert (
        post(
            api, path + "/decline", body | {"expected_version": 2}, "coordinator"
        ).status_code
        == 409
    )
    events = api.get(BASE + path + "/history", headers=auth("buyer")).json()
    assert events[-1]["action"] == "declined" and events[-1]["reason"] == body["reason"]


def test_catalogue_and_rejected_numeric_date(api):
    rows = api.get(BASE + "/products", headers=auth("buyer")).json()
    tomato = next(row for row in rows if row["id"] == terms()["product_id"])
    assert (
        tomato["name_hi"] == "टमाटर"
        and tomato["unit"] == "kg"
        and "A" in tomato["grades"]
    )
    assert (
        post(api, "/orders", terms() | {"delivery_due": 4102444800}).status_code == 422
    )


def test_mutation_rate_limit_is_scoped_by_verified_user(api):
    invalid = terms() | {"fpo_id": str(uuid4())}
    for _ in range(120):
        assert post(api, "/orders", invalid).status_code == 422
    assert post(api, "/orders", invalid).status_code == 429
    assert post(api, "/orders", invalid, "buyer-b").status_code == 422
