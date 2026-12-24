"""Additional profiles and durable agent checkpoints. No legacy tables are dropped."""

from alembic import op
from apps.api.db import profiles, checkpoints, hosted

revision = "002"
down_revision = "001"


def upgrade():
    c = op.get_bind()
    for table in (profiles, checkpoints):
        table.create(c, checkfirst=True)
    if hosted:
        c.exec_driver_sql(
            "REVOKE ALL ON ALL TABLES IN SCHEMA media_suite FROM PUBLIC, anon, authenticated"
        )
        c.exec_driver_sql(
            "ALTER DEFAULT PRIVILEGES IN SCHEMA media_suite REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated"
        )
        from sqlalchemy import inspect

        for name in inspect(c).get_table_names(schema="media_suite"):
            quoted = c.dialect.identifier_preparer.quote(name)
            c.exec_driver_sql(
                f"ALTER TABLE media_suite.{quoted} ENABLE ROW LEVEL SECURITY"
            )


def downgrade():
    raise RuntimeError(
        "Preserve profiles and checkpoints. Restore a reviewed backup separately."
    )
