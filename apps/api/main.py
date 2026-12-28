import hashlib, hmac, secrets, asyncio
from contextlib import asynccontextmanager
from fastapi import (
    FastAPI,
    Request,
    Response,
    HTTPException,
    Depends,
    UploadFile,
    File,
    Form,
)
from fastapi.responses import StreamingResponse, JSONResponse
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from pydantic import Field, SecretStr
from .copilot import *
from .seed import seed
from . import cloud
from .exports import PRODUCT_NAME, render, sheet
from .uploads import parse, publish, fields, examples
from .providers import stats


@asynccontextmanager
async def lifespan(app):
    if demo:
        with engine.begin() as c:
            seed(c)
    yield


app = FastAPI(title=PRODUCT_NAME, lifespan=lifespan)
if not hosted:
    app.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=["localhost", "127.0.0.1", "api", "testserver"],
    )
else:

    @app.middleware("http")
    async def private_response(request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "private, no-store"
        return response


@app.exception_handler(RequestValidationError)
@app.exception_handler(HTTPException)
@app.exception_handler(Exception)
async def error(req, e):
    return JSONResponse(
        dict(
            detail=e.detail
            if isinstance(e, HTTPException)
            else "Check the request and try again.",
            trace=uid(),
        ),
        status_code=getattr(
            e, "status_code", 422 if isinstance(e, RequestValidationError) else 500
        ),
    )


def require(test, msg="Permission denied.", code=403):
    if not test:
        raise HTTPException(code, msg)


def connection():
    if engine is None:
        raise HTTPException(503, "Database connection pending")
    with engine.begin() as c:
        yield c


DB = Depends(connection)


def session(req: Request, c=DB):
    if hosted:
        user = cloud.identity(req, c)
        cloud.limit(user.actor, req.method, c)
        return user
    u = one(c, sessions, id=req.cookies.get("mis", ""))
    require(u and u.expires > now(), "Sign in again.", 401)
    if req.method != "GET":
        require(hmac.compare_digest(req.headers.get("x-csrf", ""), u.csrf))
    if not demo:
        require(
            one(c, users, id=u.actor).memberships.get(
                one(c, datasets, id=u.scope).workspace
            )
            == u.role
        )
    return u


U = Depends(session)
roles = ["Admin", "Analyst", "Reviewer", "Viewer"]


def analyse(u):
    require(u.role in roles[:2])


def admin(u):
    require(u.role == "Admin")


def get(c, u, t, k):
    item = one(c, t, scope=u.scope, id=k)
    require(item, "Record unavailable.", 404)
    return item


def scope(c, u, end):
    d = one(c, datasets, id=u.scope)
    try:
        return end.isoformat() if end else d.end_day
    except Exception:
        raise HTTPException(422, "Choose a valid date.")


def pwd(value, salt):
    return hashlib.pbkdf2_hmac("sha256", value.encode(), salt.encode(), 600000).hex()


class IdLogin(BaseModel):
    user_id: str = Field(max_length=64)
    password: SecretStr = Field(min_length=1, max_length=4096)


@app.post("/api/auth/id-login")
def id_login(b: IdLogin, c=DB):
    require(hosted)
    return cloud.password_session(c, b.user_id, b.password.get_secret_value())


class Login(BaseModel):
    actor: str = ""
    password: str = ""
    role: Literal["Admin", "Analyst", "Reviewer", "Viewer"] = "Admin"
    scope: str = ""


@app.post("/api/login")
def login(b: Login, res: Response, req: Request, c=DB):
    require(not hosted, "Use Supabase Auth")
    require(req.headers.get("x-suite") == "local")
    previous = one(c, sessions, id=req.cookies.get("mis", ""))
    if demo:
        actor = "Kushagra Mishra" if b.role == "Admin" else "Demo " + b.role
        role = b.role
        s = previous.scope if previous else "demo"
    else:
        account = one(c, users, id=b.actor)
        require(
            account
            and hmac.compare_digest(account.password, pwd(b.password, secret + b.actor))
        )
        actor = b.actor
        s = b.scope
        ds = one(c, datasets, id=s)
        require(ds and ds.workspace in account.memberships)
        role = account.memberships[ds.workspace]
    if previous:
        c.execute(sessions.delete().filter_by(id=previous.id))
    token = secrets.token_hex(32)
    put(
        c,
        sessions,
        id=token,
        csrf=uid(),
        scope=s,
        actor=actor,
        role=role,
        expires=now() + 60 * num("SESSION_EXPIRE_MINUTES", 120),
    )
    res.set_cookie(
        "mis",
        token,
        httponly=True,
        samesite="strict",
        secure=not demo,
        max_age=60 * num("SESSION_EXPIRE_MINUTES", 120),
    )
    log(c, s, actor, "Signed in", role)
    return True


@app.post("/api/logout")
def logout(res: Response, u=U, c=DB):
    c.execute(sessions.delete().filter_by(id=u.id))
    res.delete_cookie("mis")
    return True


@app.post("/api/internal/consume")
def consume(req: Request):
    expected = env("CRON_SECRET", "")
    require(
        hosted
        and len(expected) >= 32
        and hmac.compare_digest(
            req.headers.get("authorization", "").encode(),
            ("Bearer " + expected).encode(),
        )
    )
    require(engine is not None, "Database unavailable", 503)
    with engine.begin() as c:
        job = tick(c)
    if job:
        bounded(job)
    return {"claimed": bool(job)}


@app.get("/api/health")
def healthcheck():
    return {"demo": demo}


@app.get("/api/ready")
def ready(response: Response):
    result = dict(
        backend=True,
        database=False,
        worker=False,
        seed=False,
        auth=cloud.configured,
        storage=cloud.private_buckets(int(now() // 60)) if hosted else False,
        ai=bool(
            yes("CLOUD_AI_ENABLED")
            and env("GROQ_API_KEY")
            and not yes("FORCE_GUIDED_OFFLINE")
        ),
    )
    if engine is not None:
        try:
            with engine.connect() as c:
                c.execute(select(profiles.c.id).limit(1))
                result.update(
                    worker=(one(c, service, id="worker") or {}).get("value", 0)
                    > now() - (150 if hosted else 20),
                    seed=bool(one(c, datasets, id="demo")),
                    database=True,
                )
        except Exception:
            result["database"] = False
    if hosted and not (result["database"] and result["storage"] and result["auth"]):
        response.status_code = 503
    return result


def allowed(c, u, d):
    return (demo and not hosted) or d["workspace"] in one(
        c, users, id=u.actor
    ).memberships


@app.get("/api/session")
def profile(u=U, c=DB):
    query = select(datasets)
    if not (demo and not hosted):
        memberships = one(c, users, id=u.actor).memberships
        query = query.where(datasets.c.workspace.in_(list(memberships)))
    return dict(
        actor=u.actor,
        role=u.role,
        csrf=u.csrf,
        scope=u.scope,
        demo=demo and not hosted,
        dataset=one(c, datasets, id=u.scope),
        settings=config(c, u.scope),
        datasets=[dict(d) for d in c.execute(query.order_by(datasets.c.created)).mappings()],
    )


@app.post("/api/datasets/{key}")
def switch(key: str, u=U, c=DB):
    d = one(c, datasets, id=key)
    require(d and allowed(c, u, d))
    put(
        c,
        sessions,
        **{
            **u,
            "scope": key,
            "role": u.role
            if demo and not hosted
            else one(c, users, id=u.actor).memberships[d.workspace],
        },
    )
    return True


@app.get("/api/templates/{kind}/{fmt}")
def template(kind: str, fmt: Literal["csv", "xlsx"], u=U):
    require(kind in fields)
    return file(sheet([fields[kind].split(), examples[kind]], fmt), kind, fmt)


@app.post("/api/upload-ticket")
def ticket(u=U, c=DB):
    require(hosted)
    analyse(u)
    ident = uid()
    return dict(id=ident, url=cloud.signed(cloud.staging(c, u, ident), upload=True))


@app.post("/api/imports")
def upload(
    filedata: UploadFile | None = File(None),
    staged: str = Form(""),
    filename: str = Form(""),
    kind: str = Form(),
    mapping: str = Form("{}"),
    confirm: bool = Form(False),
    u=U,
    c=DB,
):
    analyse(u)
    require(kind in fields)
    if staged and hosted:
        raw = cloud.storage(
            "GET", "object/authenticated/" + cloud.staging(c, u, staged)
        ).content
    else:
        require(filedata is not None)
        raw = filedata.file.read(5000001)
        filename = filedata.filename
    try:
        m = json.loads(mapping)
        data, preview = parse(kind, filename, raw, m)
    except Exception:
        raise HTTPException(
            422, "Choose a valid CSV or XLSX file under 5 MB with up to 20,000 rows."
        )
    if confirm and not preview["errors"]:
        key = publish(
            c,
            one(c, datasets, id=u.scope),
            u.actor,
            kind,
            filename,
            raw,
            m,
            data,
        )
        if hosted:
            cloud.storage(
                "POST",
                "object/uploads/"
                + cloud.prefix(c, u)
                + key
                + "."
                + filename.split(".")[-1].lower(),
                raw=raw,
            )
        put(c, sessions, **{**u, "scope": key})
        preview["scope"] = key
    return preview


@app.get("/api/analytics")
def media(
    end: date | None = None,
    market: str = "",
    brand: str = "",
    genre: str = "",
    channel: str = "",
    prime: bool = False,
    u=U,
    c=DB,
):
    return analytics(
        c,
        u.scope,
        scope(c, u, end),
        dict(market=market, brand=brand, genre=genre, channel=channel, prime=prime),
        True,
    )


def signal(c, u, e, market=""):
    sim = rows(c, sims, scope=u.scope)
    g = signals(
        u.scope, e, config(c, u.scope)["band"], json.dumps(sim) if sim else "", market
    )
    return dict(**g, simulation=sim)


@app.get("/api/dashboard")
def dashboard(end: date | None = None, u=U, c=DB):
    s = u.scope
    e = scope(c, u, end)
    a = analytics(c, s, e)
    b = match(s, e, config(c, s))
    g = signal(c, u, e)
    return dict(
        ads=a,
        bookings={k: v for k, v in b.items() if k != "items"},
        signal={k: v for k, v in g.items() if k not in ("series", "flags")},
        cases=case_list(u, c),
    )


@app.get("/api/reconciliations")
def bookings(end: date | None = None, u=U, c=DB):
    return dict(
        **match(u.scope, scope(c, u, end), config(c, u.scope)),
        decisions={x["id"]: x for x in rows(c, reviews, scope=u.scope)},
    )


@app.get("/api/alerts")
def alerts(end: date | None = None, market: str = "", u=U, c=DB):
    return signal(c, u, scope(c, u, end), market)


@app.post("/api/simulation/{kind}")
def simulate(kind: Literal["Spike", "Gap", "Duplicate", "Remove"], u=U, c=DB):
    analyse(u)
    require(u.scope == "demo")
    c.execute(sims.delete().filter_by(scope=u.scope))
    if kind != "Remove":
        put(
            c,
            sims,
            id=uid(),
            kind=kind,
            scope=u.scope,
            market="Market 04",
            minute="2026-12-07T21:10:00",
            count={"Gap": None, "Spike": 9300, "Duplicate": 3500}[kind],
            duplicates=int(kind == "Duplicate"),
            batch="Synthetic " + kind,
        )
    log(c, u.scope, u.actor, "Simulation", kind)
    return signal(c, u, "2026-12-07")


class Change(BaseModel):
    id: str = Field(default="", max_length=200)
    ids: list[str] = Field(default=[], max_length=1000)
    note: str = Field(default="", max_length=1500)
    owner: str = Field(default="", max_length=80)
    status: str = ""
    end: date | None = None


@app.post("/api/reviews")
def review(b: Change, u=U, c=DB):
    require(u.role != "Viewer" and b.status in ["Reviewed", "Reopened", "Assigned"])
    ids = {
        x["id"] for x in match(u.scope, scope(c, u, b.end), config(c, u.scope))["items"]
    }
    for k in b.ids or [b.id]:
        require(k in ids)
        old = one(c, reviews, scope=u.scope, id=k) or {}
        put(
            c,
            reviews,
            scope=u.scope,
            id=k,
            note=b.note or old.get("note", ""),
            owner=b.owner or old.get("owner", ""),
            actor=u.actor,
            status=b.status,
            updated=now(),
        )
        log(c, u.scope, u.actor, "Booking review", k, old.get("status", ""), b.status)
    return True


@app.get("/api/cases")
def case_list(u=U, c=DB):
    return sorted(rows(c, cases, scope=u.scope), key=lambda x: -x["created"])


@app.post("/api/cases/{key}/export")
def export_note(key: str, u=U, c=DB):
    require(hosted)
    item = get(c, u, cases, key)
    raw = (
        PRODUCT_NAME + "\n" + one(c, datasets, id=u.scope).name + "\n" + json.dumps(dict(item), indent=2, ensure_ascii=False)
    ).encode()
    path = "exports/" + cloud.prefix(c, u) + "investigations/" + key + ".txt"
    cloud.storage("POST", "object/" + path, raw=raw)
    log(c, u.scope, u.actor, "Export investigation", key)
    return {"url": cloud.signed(path)}


@app.post("/api/cases")
def change_case(b: Change, u=U, c=DB):
    require(u.role != "Viewer")
    s = u.scope
    lock(c, "case" + s)
    if not b.status:
        old = one(c, cases, scope=s, ref=b.id)
        if old:
            return old.id
        e = scope(c, u, b.end)
        candidates = match(s, e, config(c, s))["items"] + signal(c, u, e)["alerts"]
        x = next((x for x in candidates if x["id"] == b.id), None)
        require(x)
        rec = dict(
            id="INV-" + uid()[:7].upper(),
            ref=b.id,
            scope=s,
            issue=x["issue"],
            source=x.get("market", x.get("channel")),
            severity=x.get("severity", "Medium"),
            owner=u.actor,
            status="",
            timeline=[],
            created=now(),
            evidence=x,
        )
        b.status = "Open"
    else:
        rec = dict(get(c, u, cases, b.id))
        require(
            b.status
            in [
                "Investigating",
                "Information requested",
                "Resolved",
                "Approved",
                "Reopened",
                "Comment",
                "Assigned",
            ]
        )
        if b.status == "Resolved":
            require(b.note.strip(), "Add a resolution note.", 422)
        if b.status == "Approved":
            require(u.role == "Reviewer" and rec["status"] == "Resolved")
        if rec["status"] == "Approved":
            require(b.status == "Reopened" and u.role == "Reviewer")
    rec["timeline"].append(
        dict(
            actor=u.actor, at=stamp(now()), note=b.note, status=b.status, owner=b.owner
        )
    )
    log(c, s, u.actor, "Case", rec["id"], rec["status"], b.status)
    if b.status not in ["Comment", "Assigned"]:
        rec["status"] = b.status
    if b.owner:
        rec["owner"] = b.owner
    put(c, cases, **rec)
    return rec["id"]


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    conversation: str = Field(default="saved", max_length=80)
    end: date | None = None


@app.post("/api/conversations")
def ask(b: Question, u=U, c=DB):
    prev = (
        c.execute(
            select(messages)
            .filter_by(scope=u.scope, actor=u.actor, conversation=b.conversation)
            .order_by(messages.c.created.desc())
            .limit(1)
        )
        .mappings()
        .first()
    )
    result = answer(c, u, scope(c, u, b.end), b.question, prev.answer if prev else {})
    msg = dict(
        id=result["query_id"],
        scope=u.scope,
        actor=u.actor,
        conversation=b.conversation,
        question=b.question,
        answer=result,
        created=now(),
    )
    put(c, messages, **msg)
    return msg


@app.get("/api/conversations")
def history(u=U, c=DB):
    return sorted(
        rows(c, messages, scope=u.scope, actor=u.actor), key=lambda x: x["created"]
    )


@app.get("/api/runs")
def runs(u=U, c=DB):
    rr = sorted(rows(c, jobs, scope=u.scope), key=lambda x: -x["created"])[:40]
    statuses = {
        x.id: x.status
        for x in c.execute(
            select(reports.c.id, reports.c.status).filter_by(scope=u.scope)
        )
    }
    return [
        dict(
            **{k: v for k, v in x.items() if k != "token"},
            report=statuses.get(x["id"]),
            events=sorted(
                rows(c, events, scope=u.scope, run=x["id"]),
                key=lambda ev: ev["created"],
            ),
        )
        for x in rr
    ]


@app.post("/api/runs")
def run(b: Change, u=U, c=DB):
    analyse(u)
    require(b.id in presets)
    return enqueue(c, u.scope, u.actor, u.role, b.id, scope(c, u, b.end))


@app.post("/api/runs/{key}/{action}")
def control(key: str, action: Literal["Cancel", "Retry"], u=U, c=DB):
    analyse(u)
    j = (
        c.execute(select(jobs).filter_by(scope=u.scope, id=key).with_for_update())
        .mappings()
        .first()
    )
    require(j, "Run unavailable", 404)
    require(
        j.status
        in (
            ["queued", "running"]
            if action == "Cancel"
            else ["failed", "cancelled", "partial"]
        )
    )
    if action == "Retry":
        if j.status == "partial":
            return enqueue(
                c, u.scope, u.actor, u.role, j.preset, j.manifest["end"], "Retry"
            )
        require(
            j.status == "cancelled" or not one(c, reports, scope=u.scope, id=key),
            "Run a new analysis after correcting the inputs.",
            409,
        )
        put(c, jobs, **{**j, "status": "queued", "token": None, "updated": now()})
        if hosted:
            c.execute(
                checkpoints.update()
                .filter_by(scope=u.scope, run=key)
                .where(checkpoints.c.output.is_(None))
                .values(
                    status="queued", started=None, finished=None, retries=0, lease=0
                )
            )
        event(c, j, "Resume", "queued")
        log(c, u.scope, u.actor, "Retry", key)
        return key
    c.execute(
        jobs.update()
        .filter_by(scope=u.scope, id=key)
        .where(jobs.c.status.in_(["queued", "running"]))
        .values(status="cancelled", updated=now())
    )
    if hosted:
        c.execute(
            checkpoints.update()
            .filter_by(scope=u.scope, run=key)
            .where(checkpoints.c.output.is_(None))
            .values(status="cancelled", finished=now(), lease=0)
        )
    event(c, j, "Analysis", "cancelled")
    log(c, u.scope, u.actor, action, key)
    return key


@app.get("/api/runs/{key}/events")
def stream(key: str, req: Request, u=U, c=DB):
    get(c, u, jobs, key)

    async def send():
        last = req.headers.get("last-event-id")
        until = now() + 20
        while not await req.is_disconnected() and (not hosted or now() < until):
            with engine.connect() as db:
                if not one(db, sessions, id=u.id, scope=u.scope) or now() > u.expires:
                    return
                ev = sorted(
                    rows(db, events, scope=u.scope, run=key), key=lambda x: x["created"]
                )
                j = one(db, jobs, scope=u.scope, id=key)
            at = next((i + 1 for i, x in enumerate(ev) if x["id"] == last), 0)
            for x in ev[at:]:
                last = x["id"]
                yield f"id: {last}\ndata: {json.dumps(x)}\n\n"
            if not j or j.status not in ("queued", "running"):
                return
            await asyncio.sleep(0.5)

    return StreamingResponse(send(), media_type="text/event-stream")


@app.get("/api/reports/{key}")
def report(key: str, u=U, c=DB):
    return get(c, u, reports, key)


@app.post("/api/approvals/{key}/{action}")
def approve(key: str, action: Literal["Request", "Approve", "Reopen"], u=U, c=DB):
    lock(c, key)
    r = get(c, u, reports, key)
    require(
        r.payload["results"][N[6]]["status"] == "Validated",
        "Incomplete reports cannot be approved.",
        409,
    )
    if action == "Request":
        analyse(u)
        require(r.status == "Draft")
    else:
        require(
            u.role == "Reviewer"
            and r.status == ("Requested" if action == "Approve" else "Approved")
        )
    status = {"Approve": "Approved", "Request": "Requested", "Reopen": "Draft"}[action]
    put(
        c,
        reports,
        **{
            **r,
            "status": status,
            "reviewer": u.actor if status == "Approved" else None,
        },
    )
    j = get(c, u, jobs, key)
    put(
        c,
        jobs,
        **{
            **j,
            "status": "completed" if status == "Approved" else "waiting_for_review",
            "updated": now(),
        },
    )
    event(c, j, "Review", status)
    log(c, u.scope, u.actor, "Approval", key, r.status, status)
    return status


def file(raw, key, fmt):
    return Response(
        raw,
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f'attachment; filename="{key}.{fmt}"',
            "Cache-Control": "no-store",
        },
    )


@app.get("/api/downloads/{key}/{fmt}")
def download(
    req: Request,
    key: str,
    fmt: Literal["csv", "pdf", "xlsx", "pptx"],
    draft: bool = False,
    u=U,
    c=DB,
):
    r = get(c, u, reports, key)
    require(
        r.status == "Approved" or (draft and u.role != "Viewer"),
        "Request approval first.",
        409,
    )
    raw = render(r, fmt)
    if hosted:
        from fastapi.responses import RedirectResponse

        path = (
            ("reports/" if fmt in ("pdf", "pptx") else "exports/")
            + cloud.prefix(c, u)
            + key
            + "-"
            + r.status
            + "."
            + fmt
        )
        cloud.storage("POST", "object/" + path, raw=raw)
        link = cloud.signed(path)
        log(c, u.scope, u.actor, "Export " + fmt, key, r.status, r.status)
        if req.headers.get("x-suite") == "local":
            return {"url": link}
        return RedirectResponse(link, status_code=303)
    log(c, u.scope, u.actor, "Export " + fmt, key, r.status, r.status)
    return file(raw, key + "-" + r.status, fmt)


@app.get("/api/audit")
def trail(u=U, c=DB):
    require(u.role in ["Admin", "Reviewer"])
    return sorted(rows(c, audit, scope=u.scope), key=lambda x: -x["created"])


class Schedule(BaseModel):
    id: str
    enabled: bool
    weekday: int = Field(ge=0, le=6)
    hour: int = Field(ge=0, le=23)
    minute: int = Field(ge=0, le=59)
    on_import: bool


@app.get("/api/schedules")
def plans(u=U, c=DB):
    return dict(presets=list(presets), items=rows(c, schedules, scope=u.scope))


@app.post("/api/schedules")
def schedule(b: Schedule, u=U, c=DB):
    admin(u)
    require(b.id in presets)
    put(
        c,
        schedules,
        scope=u.scope,
        actor=u.actor,
        **{**b.model_dump(), "enabled": int(b.enabled), "on_import": int(b.on_import)},
        due=next_due(b.weekday, b.hour, b.minute),
    )
    log(c, u.scope, u.actor, "Schedule", b.id)
    return True


class Settings(BaseModel):
    timing: int = Field(ge=0, le=60)
    duration: int = Field(ge=0, le=120)
    band: int = Field(ge=1, le=20)
    provider: Literal["guided", "ollama", "groq"]
    model: str = Field(max_length=100)
    notify: bool


@app.post("/api/settings")
def settings(b: Settings, u=U, c=DB):
    admin(u)
    s = u.scope
    old = config(c, s)
    require(not hosted or b.provider != "ollama", "Ollama is local only")
    require(
        b.provider != "groq"
        or (s == "demo" and yes("CLOUD_AI_ENABLED") and env("GROQ_API_KEY")),
        "Cloud access is disabled or the key is missing.",
        409,
    )
    val = dict(**b.model_dump(), version=old["version"] + 1)
    put(c, rules, scope=s, id="active", value=val)
    log(c, s, u.actor, "Settings", str(val["version"]), old["provider"], b.provider)
    end = one(c, datasets, id=s).end_day
    before = match(s, end, old)
    after = match(s, end, val)
    return dict(
        before=before.get("review"), after=after.get("review"), version=val["version"]
    )


@app.get("/api/providers")
def providers(u=U, c=DB):
    admin(u)
    hist = stats(c, u.scope)
    recent = hist["recent"]
    success = c.scalar(
        select(func.max(audit.c.created)).where(
            audit.c.scope == u.scope, audit.c.action == "Validated response"
        )
    )
    return dict(
        **hist,
        lastSuccess=stamp(success) if success else "",
        average=round(sum(x["latency"] or 0 for x in recent) / max(1, len(recent))),
        hits=c.scalar(
            select(func.count())
            .select_from(audit)
            .where(audit.c.scope == u.scope, audit.c.action == "Cache hit")
        ),
        cooldown={
            k: max(0, int((one(c, service, id=k) or {}).get("value", 0) - now()))
            for k in ("groq", "ollama")
        },
        forced=yes("FORCE_GUIDED_OFFLINE"),
        cloud=yes("CLOUD_AI_ENABLED") and u.scope == "demo",
    )


@app.post("/api/providers")
def probe(u=U):
    admin(u)
    return generate(u.scope, u.role, "test", test=True)


@app.post("/api/reset")
def reset(b: Change, u=U, c=DB):
    admin(u)
    require(demo and u.scope == "demo" and b.id == "RESET")
    lock(c, "queuedemo")
    for t in [
        reviews,
        cases,
        rules,
        sims,
        messages,
        jobs,
        events,
        tasks,
        reports,
        schedules,
        cache,
    ]:
        c.execute(t.delete().filter_by(scope="demo"))
    from .seed import seed_cases

    seed_cases(c, sorted(rows(c, book, scope="demo"), key=lambda x: x["id"]))
    log(c, "demo", u.actor, "Reset")
    return True
