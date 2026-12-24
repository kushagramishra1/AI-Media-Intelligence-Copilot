"""Offline cloud contract tests. Never contact a hosted project."""

import base64
import json
import time
from types import SimpleNamespace
import pytest
from fastapi import HTTPException
from tests.test_suite import client
from apps.api import graph, cloud, main, db


def test_pooler():
    engine = db.cloud_engine(
        "postgres://test:example@db.invalid:6543/postgres?pgbouncer=true"
    )
    assert engine.pool.__class__.__name__ == "NullPool"
    assert engine.url.query == {"sslmode": "require"}
    with pytest.raises(ValueError):
        db.cloud_engine("postgres://test:example@db.invalid/postgres?sslmode=disable")


def test_unauthorized_consumer(client):
    assert client.post("/api/internal/consume").status_code == 403


def test_rate_limit_and_private_bucket_policy(monkeypatch):
    actor = db.uid()
    monkeypatch.setattr(cloud, "now", lambda: 1200)
    with db.engine.begin() as c:
        for _ in range(40):
            cloud.limit(actor, "POST", c)
        with pytest.raises(HTTPException) as caught:
            cloud.limit(actor, "POST", c)
        assert caught.value.status_code == 429
        cloud.limit(actor, "GET", c)
        monkeypatch.setattr(cloud, "now", lambda: 1260)
        cloud.limit(actor, "POST", c)
    monkeypatch.setattr(cloud, "configured", True)
    buckets = [
        {"id": name, "public": False} for name in ("uploads", "reports", "exports")
    ]
    monkeypatch.setattr(
        cloud, "storage", lambda *args: SimpleNamespace(json=lambda: buckets)
    )
    assert cloud.private_buckets(1)
    buckets[0]["public"] = True
    assert not cloud.private_buckets(2)
    cloud.private_buckets.cache_clear()


def test_cloud_identity(client, monkeypatch):
    monkeypatch.setattr(cloud, "configured", True)
    monkeypatch.setattr(main, "hosted", True)
    monkeypatch.setattr(main, "demo", False)
    uid = db.uid()
    body = base64.urlsafe_b64encode(
        json.dumps(
            {"sub": uid, "session_id": db.uid(), "exp": time.time() + 100}
        ).encode()
    ).decode()
    headers = {"Authorization": "Bearer example." + body + ".test"}
    monkeypatch.setattr(
        cloud.httpx,
        "get",
        lambda *a, **kw: SimpleNamespace(
            status_code=200, json=lambda: {"email_confirmed_at": "today", "id": uid}
        ),
    )
    assert client.post("/api/login", json={"role": "Admin"}).status_code == 403
    assert client.get("/api/session").status_code == 401
    assert client.get("/api/session", headers=headers).status_code == 403
    with db.engine.begin() as c:
        db.put(c, db.profiles, id=uid, actor=uid)
        db.put(c, db.users, id=uid, memberships={"demo": "Viewer"})
        db.put(c, db.datasets, id=uid, workspace="another", created=db.now())
    profile = client.get("/api/session", headers=headers).json()
    assert profile["role"] == "Viewer"
    assert all(d["workspace"] == "demo" for d in profile["datasets"])
    assert client.post("/api/datasets/" + uid, headers=headers).status_code == 403
    assert (
        client.post(
            "/api/runs", headers=headers, json={"id": "Complete analysis"}
        ).status_code
        == 403
    )


def test_private_storage(client, monkeypatch):
    monkeypatch.setattr(cloud, "private_buckets", lambda interval: True)
    user = SimpleNamespace(scope="demo", actor="test")
    with db.engine.connect() as c:
        path = cloud.staging(c, user, "a" * 32)
        assert path.startswith("uploads/") and "/demo/" in path
        with pytest.raises(HTTPException):
            cloud.staging(c, user, "../other")
    monkeypatch.setattr(cloud, "base", "https://project.invalid")
    monkeypatch.setattr(
        cloud,
        "storage",
        lambda *a, **kw: SimpleNamespace(
            json=lambda: {"signedURL": "/object/sign/reports/file?token=short"}
        ),
    )
    assert cloud.signed("reports/file").startswith(
        "https://project.invalid/storage/v1/object/sign/"
    )


def test_serverless_resume(client, monkeypatch):
    monkeypatch.setattr(graph, "hosted", True)
    actor = db.uid()
    with db.engine.begin() as c:
        db.put(c, db.users, id=actor, memberships={"demo": "Analyst"})
        end = db.one(c, db.datasets, id="demo").end_day
        ident = graph.enqueue(
            c, "demo", actor, "Analyst", "Complete analysis", end, key=actor
        )
        original = graph.tick(c)
        assert original["id"] == ident
        db.put(c, db.jobs, **{**original, "lease": 0})
    with db.engine.begin() as c:
        recovered = graph.tick(c)
    assert recovered["token"] != original["token"]
    graph.bounded(original)
    graph.bounded(recovered)
    for i in range(5):
        with db.engine.begin() as c:
            job = graph.tick(c)
        assert job and job["id"] == ident
        graph.bounded(job)
    with db.engine.begin() as c:
        assert db.one(c, db.jobs, id=ident).status == "waiting_for_review"
        checkpoints = db.rows(c, db.checkpoints, run=ident)
        assert len(checkpoints) == 8 and all(
            x["status"] == "completed" for x in checkpoints
        )
        assert len(db.rows(c, db.tasks, run=ident)) == 8
        assert len(db.rows(c, db.reports, id=ident)) == 1
