from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    Uuid,
    create_engine,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB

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
