import os, tempfile, time, io

os.environ["TEST_DB"] = "sqlite:///" + tempfile.mktemp(suffix=".db")
os.environ["FORCE_GUIDED_OFFLINE"] = "true"
os.environ["SESSION_SECRET"] = "t" * 48
os.environ["DEMO_MODE"] = "true"
from fastapi.testclient import TestClient
from apps.api.main import *
from apps.api import providers as provider_endpoint
import importlib

pr = importlib.import_module("apps.api.providers")
import pytest
from openpyxl import load_workbook
from pptx import Presentation

meta.create_all(engine)


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as client:
        login_as(client, "Admin")
        yield client


def login_as(client, role):
    assert client.post(
        "/api/login", json={"role": role}, headers={"x-suite": "local"}
    ).is_success
    client.headers["x-csrf"] = client.get("/api/session").json()["csrf"]


def test_dashboard(client):
    with engine.begin() as c:
        seed(c)
    a = client.get("/api/dashboard").json()
    assert a["ads"]["total"] == 24860 and len(a["cases"]) == 18
    assert a["bookings"]["counts"] == {
        "Matched": 942,
        "Missing log": 18,
        "Timing": 21,
        "Duration mismatch": 12,
        "Duplicate": 7,
    }
    assert a["signal"]["high"] == 18 and a["signal"]["healthy"] == 9742
    assert client.get("/api/dashboard?end=2026-11-30").json()["ads"]["total"] == 21300


def test_workflow(client, monkeypatch):
    monkeypatch.setattr(pr, "request", lambda *a, **kw: pytest.fail("provider traffic"))
    questions = [
        "Which brands led prime-time advertising last week?",
        "Break Nilora Tea down by day.",
        "Compare it with the previous seven days.",
        "Show ads shorter than booked",
        "Why was B-1024 flagged?",
        "Show high-priority device alerts",
        "Investigate the Market 04 spike at 20:15",
        "Analyse last week and draft a management report",
        "What was the audience reach?",
        "something else",
    ]
    answers = [
        client.post("/api/conversations", json={"question": q}).json()["answer"]
        for q in questions
    ]
    assert list(answers[0]["bars"].values()) == [1240, 980, 840, 720, 610]
    assert (
        sum(answers[1]["bars"].values()) == 1240
        and answers[2]["bars"]["Previous"] == 1051
    )
    assert (
        len(answers[3]["refs"]) == 12
        and "20s" in answers[4]["text"]
        and len(answers[5]["refs"]) == 18
    )
    assert (
        "8,420" in answers[6]["text"]
        and "unavailable" in answers[8]["text"]
        and answers[9]["metric"] == "unsupported"
    )
    key = answers[7]["run"]
    assert client.post("/api/runs", json={"id": "Complete analysis"}).json() == key
    with engine.begin() as c:
        j = tick(c)
    start = time.monotonic()
    execute(j)
    print("analysis", time.monotonic() - start)
    rep = client.get("/api/reports/" + key).json()
    assert rep["payload"]["results"]["Validation"]["status"] == "Validated"
    base = "/api/downloads/" + key + "/"
    assert client.get(base + "pdf").status_code == 409
    prefix = "/api/approvals/" + key + "/"
    assert client.post(prefix + "Request").is_success
    assert client.post(prefix + "Approve").status_code == 403
    login_as(client, "Reviewer")
    assert client.post(prefix + "Approve").is_success
    for fmt in ["csv", "pdf", "pptx", "xlsx"]:
        start = time.monotonic()
        raw = client.get(base + fmt).content
        print(fmt, time.monotonic() - start, len(raw))
        if fmt in ("pdf", "csv"):
            assert b"AI Media Intelligence Copilot" in raw
        if fmt == "pdf":
            assert raw.startswith(b"%PDF") and b"%%EOF" in raw
        if fmt == "csv":
            assert b"24,860" in raw
        if fmt == "xlsx":
            book = load_workbook(io.BytesIO(raw))
            assert book.properties.creator == "AI Media Intelligence Copilot"
            assert "Synthetic data" in book.active["A1"].value
        if fmt == "pptx":
            deck = Presentation(io.BytesIO(raw))
            assert deck.core_properties.title == "AI Media Intelligence Copilot"
            assert len(deck.slides) > 5
    login_as(client, "Admin")


def test_cases(client):
    g = client.get("/api/alerts").json()
    a = g["alerts"][0]
    assert (a["observed"], a["lo"], a["hi"]) == (8420, 3100, 3900)
    assert len(client.post("/api/simulation/Gap").json()["alerts"]) == 4
    assert client.post("/api/simulation/Remove").json()["alerts"] == g["alerts"]
    k = client.post("/api/cases", json={"id": a["id"]}).json()
    assert k == client.post("/api/cases", json={"id": a["id"]}).json()
    assert client.post(
        "/api/reviews", json={"id": "B-1024", "status": "Reviewed", "note": "Verify"}
    ).is_success
    assert (
        client.get("/api/reconciliations").json()["decisions"]["B-1024"]["note"]
        == "Verify"
    )
    login_as(client, "Viewer")
    assert client.post("/api/reviews", json={"status": "Reviewed"}).status_code == 403
    assert client.post("/api/runs", json={"id": "Complete analysis"}).status_code == 403
    login_as(client, "Admin")
    assert client.post("/api/reset", json={"id": "RESET"}).is_success
    assert len(client.get("/api/cases").json()) == 18


def test_upload(client):
    def upload(kind, raw):
        return client.post(
            "/api/imports",
            files={"filedata": ("test.csv", raw)},
            data={"kind": kind, "confirm": "true"},
        )

    assert upload("bookings", b"x\n=1").json()["errors"]
    for k in ("bookings", "playouts"):
        raw = client.get("/api/templates/" + k + "/csv").content
        assert upload(k, raw).json()["scope"] != "demo"
    assert client.get("/api/dashboard").json()["bookings"]["review"] == 1
    assert client.post("/api/simulation/Spike").status_code == 403
    assert client.post("/api/datasets/demo").is_success


def test_edges():
    b = dict(
        id="1",
        start="2026-12-01T23:59:00",
        channel="A",
        brand="A",
        campaign="C",
        creative="X",
        duration=30,
    )
    p = dict(b, id="S", booking="", start="2026-12-02T00:01:00")
    r = dict(duration=0, timing=2)
    assert reconcile([b], [p], r)[0]["issue"] == "Matched"
    assert reconcile([b], [dict(p, channel="B", creative="Y")], r)[0]["reasons"] == [
        "Channel",
        "Creative",
    ]
    assert all(
        x["issue"] == "Duplicate" for x in reconcile([b, dict(b, id="2")], [p], r)
    )
    assert (
        reconcile([b], [dict(p, start="2026-12-02T00:02:00")], r)[0]["issue"]
        == "Timing"
    )


def test_adapters(client, monkeypatch):
    monkeypatch.setenv("FORCE_GUIDED_OFFLINE", "false")
    monkeypatch.setenv("CLOUD_AI_ENABLED", "true")
    monkeypatch.setenv("GROQ_API_KEY", "fixture")
    seen = []

    def fake(self, method, url, **kw):
        seen.append(url)
        body = (
            {"models": [{"name": "qwen3:4b"}]}
            if url.endswith("tags")
            else {"data": [{"id": "openai/gpt-oss-20b"}]}
            if url.endswith("models")
            else {
                "message": {"content": '{"metric":"brands"}'},
                "choices": [{"message": {"content": '{"focus":"advertising"}'}}],
            }
        )
        return pr.httpx.Response(200, json=body, request=pr.httpx.Request(method, url))

    monkeypatch.setattr(pr.httpx.Client, "request", fake)
    assert generate("demo", "Admin", "test", question="test").mode == "Local AI"
    with engine.begin() as c:
        put(c, rules, id="active", scope="demo", value={"provider": "groq"})
    assert generate("demo", "Admin", "test", facts={"spots": 100}).mode == "Cloud AI"
    assert generate("demo", "Admin", "test", facts={"spots": 100}).cached
    assert len(seen) == 4
