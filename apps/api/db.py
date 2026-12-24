import os, time, uuid
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import (
    MetaData,
    Table,
    Column,
    String,
    Integer,
    Float,
    JSON,
    ForeignKey,
    create_engine,
    URL,
    select,
    Index,
)
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

root = Path(__file__).resolve().parents[2]
load_dotenv(root / ".env")
env = os.getenv


def yes(k, d="false"):
    return env(k, d).lower() == "true"


def num(k, d):
    return int(env(k, str(d)))


demo = yes("DEMO_MODE", "true")
ist = ZoneInfo(env("APP_TIMEZONE", "Asia/Kolkata"))


def uid():
    return uuid.uuid4().hex


def now():
    return datetime.now(timezone.utc).timestamp()


def stamp(t):
    return datetime.fromtimestamp(t, ist).strftime("%d %b %Y %H:%M:%S IST")


secret = env("SESSION_SECRET", "")
if len(secret) < 32 or (env("APP_ENV") == "production" and demo):
    raise RuntimeError("Check environment and secret settings")
url = env("TEST_DB") or URL.create(
    "postgresql+psycopg",
    env("POSTGRES_USER", "media_admin"),
    env("POSTGRES_PASSWORD"),
    host=env("POSTGRES_HOST", "localhost"),
    port=num("POSTGRES_PORT", 5432),
    database=env("POSTGRES_DB", "media_intelligence"),
)
engine = create_engine(
    url,
    pool_pre_ping=True,
    **(
        {"pool_size": 12}
        if not isinstance(url, str)
        else {"connect_args": {"timeout": 30}}
    ),
)
meta = MetaData()


def table(name, fields, scope=True):
    cols = (
        [Column("scope", String, ForeignKey("datasets.id"), primary_key=True)]
        if scope
        else []
    )
    for f in fields.split():
        key, _, typ = f.partition(":")
        cols.append(
            Column(
                key,
                dict(i=Integer, j=JSON, t=Float).get(typ, String),
                primary_key=key == "id",
            )
        )
    return Table(name, meta, *cols)


datasets = table(
    "datasets", "id workspace name end_day created:t counts:j digest", False
)
users = table("users", "id password memberships:j", False)
sessions = table("sessions", "id actor role expires:t csrf scope", False)
book = table(
    "bookings", "id campaign brand channel creative start duration:i source row_num:i"
)
spot = table(
    "playouts",
    "id booking campaign brand channel creative start duration:i source row_num:i market genre",
)
Index("spot_period", spot.c.scope, spot.c.start)
bucket = table("telemetry", "id market minute count:i duplicates:i batch")
device = table("devices", "id delay:i interval:i duplicates:i rate:i")
labels = table("evaluation", "id incident:i")
reviews = table("reviews", "id status owner note actor updated:t")
cases = table(
    "investigations",
    "id ref issue source severity owner status timeline:j created:t evidence:j",
)
Index("case_ref", cases.c.scope, cases.c.ref, unique=True)
rules = table("settings", "id value:j")
sims = table("simulations", "id kind market minute count:i duplicates:i batch")
messages = table("messages", "id actor conversation question answer:j created:t")
imports = table("imports", "id actor digest kind mapping:j errors:j created:t")
jobs = table(
    "runs",
    "id actor role trigger preset manifest:j status lease:t token created:t updated:t dedup",
)
Index("once", jobs.c.scope, jobs.c.dedup, unique=True)
events = table("events", "id run node status created:t detail")
Index("timeline", events.c.scope, events.c.run, events.c.created)
tasks = table("tasks", "id run node result:j")
reports = table("reports", "id status payload:j created:t reviewer")
audit = table("audit", "id actor action target previous current created:t")
schedules = table(
    "schedules", "id actor enabled:i weekday:i hour:i minute:i due:t on_import:i"
)
service = table("service", "id value:j", False)
usage = table(
    "provider_calls",
    "id provider model created:t tokens:i latency:i status scope",
    False,
)
cache = table("validated_cache", "id created:t payload:j")


def one(c, t, **kw):
    return c.execute(select(t).filter_by(**kw)).mappings().first()


def rows(c, t, **kw):
    return [dict(r) for r in c.execute(select(t).filter_by(**kw)).mappings()]


def put(c, t, **kw):
    from sqlalchemy.dialects.postgresql import insert

    if c.dialect.name == "sqlite":
        from sqlalchemy.dialects.sqlite import insert
    stmt = insert(t).values(**kw)
    c.execute(
        stmt.on_conflict_do_update(
            index_elements=list(t.primary_key),
            set_={k: v for k, v in kw.items() if k not in t.primary_key.columns},
        )
    )


def bulk(c, t, data):
    if not data:
        return
    if c.dialect.name == "postgresql":
        keys = list(data[0])
        with c.connection.driver_connection.cursor() as cur:
            with cur.copy(f"COPY {t.name} ({','.join(keys)}) FROM STDIN") as stream:
                for r in data:
                    stream.write_row(tuple(r[k] for k in keys))
    else:
        c.execute(t.insert(), data)


def log(c, s, a, action, target="", old="", new=""):
    c.execute(
        audit.insert().values(
            scope=s,
            id=uid(),
            actor=a,
            action=action,
            target=target,
            previous=old,
            current=new,
            created=now(),
        )
    )


def config(c, s):
    return {
        **dict(
            timing=num("TIMING_TOLERANCE_MINUTES", 2),
            duration=num("DURATION_TOLERANCE_SECONDS", 0),
            band=4,
            version=1,
            provider="guided" if env("AI_PROVIDER") == "guided" else "ollama",
            notify=True,
            model=env("OLLAMA_MODEL", "qwen3:4b"),
        ),
        **(one(c, rules, scope=s, id="active") or {}).get("value", {}),
    }


def lock(c, key):
    if c.dialect.name == "postgresql":
        from sqlalchemy import text

        c.execute(text("select pg_advisory_xact_lock(hashtext(:k))"), dict(k=key))
