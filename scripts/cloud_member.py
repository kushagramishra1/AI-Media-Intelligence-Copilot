"""Run only from a trusted operator terminal against the existing project."""

import argparse
from uuid import UUID
from apps.api.db import (
    engine,
    hosted,
    datasets,
    profiles,
    users,
    put,
    one,
    uid,
    now,
    log,
    datetime,
    ist,
    lock,
)
from apps.api.seed import seed
from apps.api.cloud import configured, base, key
import httpx

p = argparse.ArgumentParser()
p.add_argument("user", type=UUID)
p.add_argument("workspace")
p.add_argument("role", choices=["Admin", "Analyst", "Reviewer", "Viewer"])
args = p.parse_args()
if not hosted or not configured or not args.workspace.strip():
    raise SystemExit("Configure the existing project and workspace first.")
ident = str(args.user)
headers = {"apikey": key}
if key.startswith("eyJ"):
    headers["Authorization"] = "Bearer " + key
r = httpx.get(base + "/auth/v1/admin/users/" + ident, headers=headers, timeout=10)
if (
    r.status_code != 200
    or r.json().get("id") != ident
    or not r.json().get("email_confirmed_at")
):
    raise SystemExit("Select a verified Supabase Auth user.")
actor = "supabase:" + ident
with engine.begin() as c:
    lock(c, "membership")
    if args.workspace == "demo":
        seed(c, provision=True)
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
    old = one(c, users, id=actor)
    memberships = dict(old.memberships) if old else {}
    previous = memberships.get(args.workspace, "")
    memberships[args.workspace] = args.role
    put(c, users, id=actor, memberships=memberships)
    put(c, profiles, id=ident, actor=actor, email=r.json()["email"])
    log(c, scope, "Cloud operator", "Membership", actor, previous, args.role)
