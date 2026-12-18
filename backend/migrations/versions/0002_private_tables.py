"""Limit browser database access on hosted Postgres installations."""

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade():
    for table in ("organizations", "memberships", "farmers", "audit_events"):
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        for role in ("anon", "authenticated"):
            op.execute(f"""DO $$ BEGIN
            IF EXISTS (SELECT FROM pg_roles WHERE rolname = '{role}') THEN
                REVOKE ALL ON TABLE {table} FROM {role};
            END IF;
            END $$""")


def downgrade():
    raise RuntimeError(
        "Restoring browser database grants requires an explicit security review"
    )
