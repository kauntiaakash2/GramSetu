"""Create the synthetic registry atomically. Refuse conflicting identities."""

import argparse

from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert

from .config import Settings
from .db import (
    availability,
    engine_for,
    farmers,
    memberships,
    organizations,
    products,
    suppliers,
)
from .security import ACCOUNTS, Identity, fixture_id


def ensure(db, table, values):
    primary = [column.name for column in table.primary_key]
    db.execute(
        insert(table).values(**values).on_conflict_do_nothing(index_elements=primary)
    )
    row = (
        db.execute(select(table).filter_by(**{key: values[key] for key in primary}))
        .mappings()
        .one()
    )
    if any(row[key] != value for key, value in values.items()):
        raise RuntimeError("Synthetic fixture conflicts with existing data")


def seed(settings: Settings):
    if settings.auth_mode != "demo":
        raise ValueError("Seed requires explicit local demo mode")
    engine = engine_for(settings)
    try:
        with engine.begin() as db:
            db.execute(text("select pg_advisory_xact_lock(472701)"))
            for account, (org, role) in ACCOUNTS.items():
                org_id = fixture_id("org:" + org)
                ensure(
                    db,
                    organizations,
                    {
                        "id": org_id,
                        "name": "Synthetic " + org,
                        "type": "BUYER" if org.startswith("buyer") else "FPO",
                    },
                )
                ensure(
                    db,
                    memberships,
                    {
                        "user_id": fixture_id("user:" + account),
                        "org_id": org_id,
                        "role": role,
                    },
                )
            ensure(
                db,
                products,
                {
                    "id": fixture_id("product:tomato"),
                    "name": "Tomato",
                    "name_hi": "टमाटर",
                    "unit": "kg",
                    "grades": ["A", "B"],
                    "active": True,
                },
            )
            for suffix in ("a", "b"):
                ensure(
                    db,
                    suppliers,
                    {
                        "buyer_org_id": fixture_id("org:buyer-" + suffix),
                        "fpo_id": fixture_id("org:village-" + suffix),
                    },
                )
            for number in range(1, 7):
                ensure(
                    db,
                    farmers,
                    {
                        "id": fixture_id(f"farmer:{number}"),
                        "fpo_id": fixture_id(
                            "org:village-a" if number <= 5 else "org:village-b"
                        ),
                        "display_name": f"Synthetic grower {number}",
                        "active": True,
                    },
                )
                db.execute(
                    insert(availability)
                    .values(
                        farmer_id=fixture_id(f"farmer:{number}"),
                        product_id=fixture_id("product:tomato"),
                        grade="A",
                        available_g=(150, 120, 100, 80, 50, 100)[number - 1] * 1000,
                    )
                    .on_conflict_do_nothing()
                )
    finally:
        engine.dispose()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--password-for", choices=ACCOUNTS)
    account = parser.parse_args().password_for
    settings = Settings()
    if account:
        print(Identity(settings).password(account))
    else:
        seed(settings)
