"""Provision a local non-demo member. Run from a secured server terminal."""

import argparse, getpass
from apps.api.main import (
    engine,
    users,
    one,
    put,
    demo,
    secret,
    pwd,
    datasets,
    uid,
    now,
    roles,
    log,
    ist,
    datetime,
)

parser = argparse.ArgumentParser()
parser.add_argument("actor")
parser.add_argument("workspace")
parser.add_argument("role", choices=roles)
args = parser.parse_args()
if demo or args.workspace in ("demo", "uploads"):
    raise SystemExit("Use a dedicated non-demo workspace.")
password = getpass.getpass("Password (at least 14 characters) ")
if len(password) < 14 or getpass.getpass("Confirm password ") != password:
    raise SystemExit("Password check failed.")
with engine.begin() as c:
    user = one(c, users, id=args.actor)
    memberships = dict(user.memberships if user else {})
    memberships[args.workspace] = args.role
    put(
        c,
        users,
        id=args.actor,
        password=pwd(password, secret + args.actor),
        memberships=memberships,
    )
    d = one(c, datasets, workspace=args.workspace)
    scope = d.id if d else uid()
    if not d:
        put(
            c,
            datasets,
            id=scope,
            workspace=args.workspace,
            name=args.workspace,
            end_day=str(datetime.now(ist).date()),
            created=now(),
            counts={},
            digest="",
        )
    log(c, scope, "Local operator", "Membership", args.actor, "", args.role)
    print("Dataset ID", scope)
