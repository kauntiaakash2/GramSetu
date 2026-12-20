from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    Computed,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Uuid,
    create_engine,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB

from .config import Settings

metadata = MetaData()


def common():
    return [
        Column("version", Integer, nullable=False, server_default="1"),
        Column(
            "created_at",
            DateTime(timezone=True),
            nullable=False,
            server_default=func.now(),
        ),
        CheckConstraint("version >= 1"),
    ]


organizations = Table(
    "organizations",
    metadata,
    Column("id", Uuid, primary_key=True),
    Column("name", String(120), nullable=False),
    Column("type", String, nullable=False),
    CheckConstraint("type IN ('FPO','BUYER')"),
    *common(),
)
memberships = Table(
    "memberships",
    metadata,
    Column("user_id", Uuid, primary_key=True),
    Column(
        "org_id",
        ForeignKey("organizations.id", ondelete="RESTRICT"),
        primary_key=True,
        index=True,
    ),
    Column("role", String, nullable=False),
    CheckConstraint("role IN ('coordinator','buyer','admin')"),
    *common(),
)
farmers = Table(
    "farmers",
    metadata,
    Column("id", Uuid, primary_key=True),
    Column(
        "fpo_id",
        ForeignKey("organizations.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    ),
    Column("display_name", String(120), nullable=False),
    Column("active", Boolean, nullable=False, server_default=text("true")),
    *common(),
)
audit = Table(
    "audit_events",
    metadata,
    Column("id", Uuid, primary_key=True),
    Column("actor", Uuid, nullable=False),
    Column(
        "org_id",
        ForeignKey("organizations.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    ),
    Column("entity_id", Uuid, nullable=False),
    Column("action", String, nullable=False),
    Column("reason", String, nullable=False),
    Column("safe_diff", JSONB, nullable=False),
    Column(
        "created_at", DateTime(timezone=True), server_default=func.now(), nullable=False
    ),
)


def engine_for(settings: Settings):
    return create_engine(
        settings.database_url.get_secret_value(),
        pool_pre_ping=True,
        hide_parameters=True,
        connect_args={"connect_timeout": 3},
    )


# Phase 03 commercial records
products = Table(
    "products",
    metadata,
    Column("id", Uuid, primary_key=True),
    Column("name", String, nullable=False),
    Column("name_hi", String, nullable=False),
    Column("unit", String, nullable=False),
    Column("grades", ARRAY(String), nullable=False),
    Column("active", Boolean, nullable=False),
    CheckConstraint("unit='kg'"),
    *common(),
)
suppliers = Table(
    "buyer_suppliers",
    metadata,
    Column("buyer_org_id", ForeignKey("organizations.id"), primary_key=True),
    Column("fpo_id", ForeignKey("organizations.id"), primary_key=True),
    CheckConstraint("buyer_org_id <> fpo_id"),
)
orders = Table(
    "orders",
    metadata,
    Column("id", Uuid, primary_key=True),
    Column("reference", String, nullable=False, unique=True),
    Column("buyer_org_id", Uuid, nullable=False),
    Column("fpo_id", Uuid, nullable=False),
    ForeignKeyConstraint(
        ["buyer_org_id", "fpo_id"],
        ["buyer_suppliers.buyer_org_id", "buyer_suppliers.fpo_id"],
        ondelete="RESTRICT",
    ),
    Column("product_id", ForeignKey("products.id"), nullable=False),
    Column("commodity", String, nullable=False),
    Column("grade", String, nullable=False),
    Column("requested_g", BigInteger, nullable=False),
    Column("price_paise_per_kg", BigInteger, nullable=False),
    Column(
        "gross_paise",
        BigInteger,
        Computed("(requested_g * price_paise_per_kg + 500) / 1000", persisted=True),
    ),
    Column("currency", String, nullable=False),
    Column("delivery_due", Date, nullable=False),
    Column("destination", String(200), nullable=False),
    Column("payment_terms", String, nullable=False),
    Column("payment_due", Date, nullable=False),
    Column("status", String, nullable=False),
    Column("terms_version", Integer, nullable=False),
    Column("created_by", Uuid, nullable=False),
    Column("confirmed_by", Uuid),
    Column("confirmed_at", DateTime(timezone=True)),
    Column("reason", String(500)),
    Column(
        "updated_at", DateTime(timezone=True), nullable=False, server_default=func.now()
    ),
    *common(),
    CheckConstraint(
        "requested_g BETWEEN 1 AND 1000000000 AND price_paise_per_kg BETWEEN 1 AND 100000000"
    ),
    CheckConstraint("currency='INR' AND terms_version >= 1"),
    CheckConstraint("payment_due >= delivery_due AND payment_terms='BY_DUE_DATE'"),
    CheckConstraint("status IN ('REQUESTED','CONFIRMED','ALLOCATED','CANCELLED')"),
    CheckConstraint(
        "(confirmed_at IS NULL) = (confirmed_by IS NULL) AND (status <> 'CONFIRMED' OR confirmed_by IS NOT NULL)"
    ),
    CheckConstraint("(status='CANCELLED') = (reason IS NOT NULL)"),
    CheckConstraint("length(trim(destination)) > 0"),
)
Index(
    "ix_orders_buyer_created", orders.c.buyer_org_id, orders.c.created_at, orders.c.id
)
Index("ix_orders_fpo_created", orders.c.fpo_id, orders.c.created_at, orders.c.id)
Index("ix_audit_entity", audit.c.entity_id)
operations = Table(
    "operations",
    metadata,
    Column("actor_id", Uuid, primary_key=True),
    Column("operation_id", Uuid, primary_key=True),
    Column("payload_hash", String(64), nullable=False),
    Column("response", JSONB, nullable=False),
)

availability = Table(
    "farmer_availability",
    metadata,
    Column("farmer_id", ForeignKey("farmers.id"), primary_key=True),
    Column("product_id", ForeignKey("products.id"), primary_key=True),
    Column("grade", String, primary_key=True),
    Column("available_g", BigInteger, nullable=False),
    CheckConstraint("available_g BETWEEN 0 AND 1000000000"),
    *common(),
)
commitments = Table(
    "commitments",
    metadata,
    Column("order_id", ForeignKey("orders.id"), primary_key=True),
    Column("farmer_id", ForeignKey("farmers.id"), primary_key=True, index=True),
    Column("committed_g", BigInteger, nullable=False),
    CheckConstraint("committed_g BETWEEN 1 AND 1000000000"),
)
estimates = Table(
    "estimates",
    metadata,
    Column("id", Uuid, primary_key=True),
    Column("order_id", ForeignKey("orders.id"), nullable=False, index=True),
    Column("order_version", Integer, nullable=False),
    Column("rejected_g", BigInteger, nullable=False),
    Column("salvage_paise", BigInteger, nullable=False),
    Column("salvage_note", String(200), nullable=False),
    Column("recorded_by", Uuid, nullable=False),
    Column(
        "created_at", DateTime(timezone=True), server_default=func.now(), nullable=False
    ),
    CheckConstraint("rejected_g >= 0 AND salvage_paise >= 0"),
)
costs = Table(
    "costs",
    metadata,
    Column("id", Uuid, primary_key=True),
    Column("estimate_id", ForeignKey("estimates.id"), nullable=False),
    Column("order_id", ForeignKey("orders.id"), nullable=False),
    Column("category", String, nullable=False),
    Column("borne_by", String, nullable=False),
    Column("amount_paise", BigInteger, nullable=False),
    Column("estimated_or_actual", String, nullable=False),
    Column("status", String, nullable=False),
    Column("recorded_by", Uuid, nullable=False),
    Column(
        "created_at", DateTime(timezone=True), server_default=func.now(), nullable=False
    ),
    CheckConstraint(
        "amount_paise >= 0 AND estimated_or_actual='estimated' AND status='estimated'"
    ),
    CheckConstraint("borne_by IN ('farmer','buyer','fpo')"),
    CheckConstraint("category IN ('transport','packaging','handling','other')"),
)
trader_quotes = Table(
    "trader_quotes",
    metadata,
    Column("estimate_id", ForeignKey("estimates.id"), primary_key=True),
    Column("order_id", ForeignKey("orders.id"), nullable=False),
    Column("product_id", ForeignKey("products.id"), nullable=False),
    Column("grade", String(32), nullable=False),
    Column("quantity_g", BigInteger, nullable=False),
    Column("price_paise_per_kg", BigInteger, nullable=False),
    Column("quoted_at", Date, nullable=False),
    Column("valid_until", Date, nullable=False),
    Column("payment_terms", String(160), nullable=False),
    CheckConstraint(
        "price_paise_per_kg > 0 AND quantity_g > 0 AND valid_until >= quoted_at"
    ),
)
