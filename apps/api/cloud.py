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
    profile = one(c, profiles, id=user["id"])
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
