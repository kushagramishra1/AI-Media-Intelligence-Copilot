"""Supabase Auth and private Storage. Only the backend receives the secret key."""

import base64
import hashlib
import json
import re
from functools import lru_cache
from urllib.parse import urlsplit
import httpx
from fastapi import HTTPException
from .db import env, one, put, profiles, users, datasets, sessions, now, select, uid

base = (env("SUPABASE_URL") or env("NEXT_PUBLIC_SUPABASE_URL") or "").rstrip("/")
key = env("SUPABASE_SECRET_KEY") or env("SUPABASE_SERVICE_ROLE_KEY") or ""
configured = bool(re.fullmatch(r"https://[A-Za-z0-9.-]+", base) and key)


def limit(actor, method, connection):
    """Use a separate short transaction so long reads never block a user's writes."""
    from .db import engine, service, lock

    group = "read" if method == "GET" else "write"
    key = "rate:" + group + ":" + actor
    minute = int(now() // 60)
    from contextlib import nullcontext

    with (
        nullcontext(connection)
        if connection.dialect.name == "sqlite"
        else engine.begin()
    ) as c:
        lock(c, key)
        row = one(c, service, id=key)
        count = row.value["count"] if row and row.value["minute"] == minute else 0
        if count >= (240 if group == "read" else 40):
            raise HTTPException(429, "Please retry next minute")
        put(c, service, id=key, value={"minute": minute, "count": count + 1})


def password_session(c, user_id, password):
    """Resolve an ID privately and delegate password verification to Supabase."""
    from uuid import UUID

    invalid = HTTPException(401, "Invalid credentials")
    try:
        ident = str(UUID(user_id.strip().removeprefix("supabase:")))
    except ValueError:
        raise invalid
    public = env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") or env(
        "NEXT_PUBLIC_SUPABASE_ANON_KEY"
    )
    if not configured or not public:
        raise HTTPException(503, "Sign-in unavailable")
    profile = one(c, profiles, id=ident)
    if not profile or not profile.email:
        raise invalid
    limit("signin:" + ident, "POST", c)
    try:
        response = httpx.post(
            base + "/auth/v1/token?grant_type=password",
            headers={"apikey": public},
            json={"email": profile.email, "password": password},
            timeout=15,
        )
        if response.status_code == 429:
            raise HTTPException(429, "Try again later")
        if 400 <= response.status_code < 500:
            raise invalid
        response.raise_for_status()
        data = response.json()
        if data["user"]["id"] != ident or not data["user"].get("email_confirmed_at"):
            raise invalid
        return {k: data[k] for k in ("access_token", "refresh_token")}
    except (httpx.HTTPError, KeyError, TypeError, ValueError):
        raise HTTPException(503, "Sign-in unavailable")


def claim_invitation(c, user):
    """Only a verified Supabase identity can consume an operator-created invite."""
    from .db import service, lock, log

    email = user.get("email", "").strip().lower()
    if not email or not user.get("email_confirmed_at"):
        return None
    invite = "invite:demo:" + hashlib.sha256(email.encode()).hexdigest()
    lock(c, "membership")
    existing = one(c, profiles, id=user["id"])
    if existing:
        return existing
    row = one(c, service, id=invite)
    if not row or row.value.get("expires", 0) <= now():
        return None
    actor = "supabase:" + user["id"]
    if one(c, users, id=actor) or not one(c, datasets, id="demo", workspace="demo"):
        return None
    c.execute(service.delete().filter_by(id=invite))
    put(c, users, id=actor, memberships={"demo": "Admin"})
    put(c, profiles, id=user["id"], actor=actor, email=email)
    log(c, "demo", "Cloud operator", "Membership", actor, "", "Admin")
    return one(c, profiles, id=user["id"])


def first_workspace(c, user):
    """Give a new verified identity access only to its own empty dataset."""
    from .db import datetime, ist, lock, log

    email = (user.get("email") or "").strip().lower()
    if not email or not user.get("email_confirmed_at"):
        return None
    lock(c, "membership")
    existing = one(c, profiles, id=user["id"])
    if existing:
        return existing
    actor = "supabase:" + user["id"]
    if one(c, users, id=actor):
        return None
    workspace = uid()
    scope = uid()
    c.execute(
        datasets.insert().values(
            id=scope,
            workspace=workspace,
            name="My workspace",
            end_day=str(datetime.now(ist).date()),
            created=now(),
            counts={},
            digest="",
        )
    )
    c.execute(users.insert().values(id=actor, memberships={workspace: "Analyst"}))
    c.execute(profiles.insert().values(id=user["id"], actor=actor, email=email))
    log(c, scope, actor, "Workspace created", workspace, "", "Analyst")
    return one(c, profiles, id=user["id"])


def identity(req, c):
    token = req.headers.get("authorization", "")
    if not configured:
        raise HTTPException(503, "Authentication setup pending")
    if not token.startswith("Bearer ") or len(token) > 12000:
        raise HTTPException(401, "Sign in required")
    try:
        response = httpx.get(
            base + "/auth/v1/user",
            headers={"apikey": key, "Authorization": token},
            timeout=8,
        )
        if response.status_code != 200:
            raise HTTPException(
                401 if response.status_code in (400, 401, 403) else 503, "Check sign-in"
            )
        user = response.json()
        # Supabase has validated this token. Never take permissions from JWT metadata.
        claims = json.loads(base64.urlsafe_b64decode(token.split(".")[1] + "==="))
        if (
            not user.get("email_confirmed_at")
            or claims["sub"] != user["id"]
            or claims["exp"] <= now()
        ):
            raise HTTPException(401, "Verify your email")
        sid = hashlib.sha256(
            (user["id"] + ":" + claims["session_id"]).encode()
        ).hexdigest()
    except (httpx.HTTPError, KeyError, ValueError, IndexError, TypeError):
        raise HTTPException(503, "Authentication unavailable")
    profile = (
        one(c, profiles, id=user["id"])
        or claim_invitation(c, user)
        or first_workspace(c, user)
    )
    account = profile and one(c, users, id=profile.actor)
    if not account or not account.memberships:
        raise HTTPException(403, "Workspace access pending")
    old = one(c, sessions, id=sid)
    if old and old.actor != account.id:
        raise HTTPException(403)
    query = select(datasets).where(datasets.c.workspace.in_(list(account.memberships)))
    if old:
        query = query.where(datasets.c.id == old.scope)
    ds = c.execute(query.order_by(datasets.c.created)).mappings().first()
    if not ds or account.memberships[ds.workspace] not in (
        "Admin",
        "Reviewer",
        "Viewer",
        "Analyst",
    ):
        raise HTTPException(403, "Workspace access pending")
    role = account.memberships[ds.workspace]
    if not old or old.role != role or old.expires != claims["exp"]:
        put(
            c,
            sessions,
            id=sid,
            actor=account.id,
            scope=ds.id,
            role=role,
            expires=claims["exp"],
            csrf=uid(),
        )
    return one(c, sessions, id=sid)


def storage(method, path, raw=None, body=None):
    if not configured:
        raise HTTPException(503, "Storage setup pending")
    headers = {"apikey": key}
    if key.startswith("eyJ"):
        headers["Authorization"] = "Bearer " + key
    if raw is not None:
        headers.update({"Content-Type": "application/octet-stream", "x-upsert": "true"})
    try:
        r = httpx.request(
            method,
            base + "/storage/v1/" + path,
            headers=headers,
            content=raw,
            json=body,
            timeout=20,
        )
        r.raise_for_status()
        return r
    except httpx.HTTPError:
        raise HTTPException(503, "Private storage unavailable")


@lru_cache(maxsize=2)
def private_buckets(interval):
    """Cache once per minute per process. Never accept a public bucket."""
    if not configured:
        return False
    try:
        buckets = storage("GET", "bucket").json()
        return {"uploads", "reports", "exports"} <= {
            b["id"] for b in buckets if b.get("public") is False
        }
    except (HTTPException, ValueError, KeyError, TypeError):
        return False


def prefix(c, u):
    if not private_buckets(int(now() // 60)):
        raise HTTPException(503, "Check private storage configuration")
    workspace = one(c, datasets, id=u.scope).workspace
    return hashlib.sha256(workspace.encode()).hexdigest() + "/" + u.scope + "/"


def staging(c, u, ident):
    if not re.fullmatch("[a-f0-9]{32}", ident):
        raise HTTPException(422)
    return (
        "uploads/"
        + prefix(c, u)
        + hashlib.sha256(u.actor.encode()).hexdigest()
        + "/"
        + ident
    )


def signed(path, upload=False):
    action = "upload/sign/" if upload else "sign/"
    data = storage(
        "POST", "object/" + action + path, body={} if upload else {"expiresIn": 60}
    ).json()
    result = data["url" if upload else "signedURL"]
    if not result.startswith("/object/") or urlsplit(result).netloc:
        raise HTTPException(503)
    return base + "/storage/v1" + result
