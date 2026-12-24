"""Index membership and bounded workflow lookups without rewriting existing data."""
from alembic import op
from sqlalchemy import Index
from apps.api.db import datasets, jobs, checkpoints, schedules, usage

revision = "003"
down_revision = "002"


def upgrade():
    for name, columns in (
        ("suite_workspaces", [datasets.c.workspace, datasets.c.created]),
        ("suite_claim", [jobs.c.status, jobs.c.lease, jobs.c.created]),
        ("suite_steps", [checkpoints.c.scope, checkpoints.c.run, checkpoints.c.status]),
        ("suite_schedule", [schedules.c.enabled, schedules.c.due]),
        ("suite_budget", [usage.c.provider, usage.c.created]),
    ):
        Index(name, *columns).create(op.get_bind(), checkfirst=True)


def downgrade():
    raise RuntimeError("Review any schema rollback with the database owner.")
