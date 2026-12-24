from alembic import context
from apps.api.db import engine, meta, hosted, cloud_engine, env

if hosted:
    direct = env("MIGRATION_DATABASE_URL") or env("POSTGRES_URL_NON_POOLING")
    if not direct:
        raise RuntimeError(
            "Set MIGRATION_DATABASE_URL to a direct or session connection"
        )
    engine = cloud_engine(direct)
    if engine.url.port == 6543:
        raise RuntimeError("Use the session pooler for migrations")

with engine.begin() as c:
    if hosted:
        c.exec_driver_sql("CREATE SCHEMA IF NOT EXISTS media_suite")
        c.exec_driver_sql(
            "REVOKE ALL ON SCHEMA media_suite FROM PUBLIC, anon, authenticated"
        )
    context.configure(
        connection=c,
        target_metadata=meta,
        version_table_schema="media_suite" if hosted else None,
    )
    context.run_migrations()
