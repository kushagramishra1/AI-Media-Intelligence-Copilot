from pathlib import Path
from dotenv import dotenv_values
import subprocess, tempfile, os, sys

config = dotenv_values(".env")
if config["POSTGRES_HOST"] != "127.0.0.1":
    sys.exit("Use native settings or Docker Compose")
folder = next(
    Path("apps/web/node_modules/@embedded-postgres").rglob("initdb.exe")
).parent.resolve()
data = Path("data/pg").resolve()
data.parent.mkdir(exist_ok=True)


def call(name, *args, check=True):
    return subprocess.run(
        [str(folder / (name + ".exe")), *args], check=check
    ).returncode


if "stop" in sys.argv:
    call("pg_ctl", "-D", data, "stop")
    sys.exit()
user = config["POSTGRES_USER"]
port = config["POSTGRES_PORT"]
if not (data / "PG_VERSION").exists():
    with tempfile.NamedTemporaryFile(mode="w", delete=False) as f:
        f.write(config["POSTGRES_PASSWORD"])
    try:
        call(
            "initdb",
            "-D",
            data,
            "-U",
            user,
            "--auth=scram-sha-256",
            "--encoding=UTF8",
            "--locale=C",
            "--pwfile=" + f.name,
        )
    finally:
        os.unlink(f.name)
if call("pg_ctl", "-D", data, "status", check=False):
    call(
        "pg_ctl",
        "-D",
        data,
        "-l",
        data.parent / "pg.log",
        "-o",
        f"-p {port} -h 127.0.0.1",
        "-w",
        "start",
    )
import psycopg
from psycopg import sql

with psycopg.connect(
    host="127.0.0.1",
    port=port,
    user=user,
    password=config["POSTGRES_PASSWORD"],
    dbname="postgres",
    autocommit=True,
) as c:
    db = config["POSTGRES_DB"]
    if not c.execute("select 1 from pg_database where datname=%s", (db,)).fetchone():
        c.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(db)))
