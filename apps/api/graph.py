import json, threading, traceback
from typing import TypedDict, Annotated
from langgraph.graph import StateGraph, START, END
from .metrics import *
from .providers import generate
from sqlalchemy.exc import OperationalError

N = [
    "Orchestrator",
    "Ingestion",
    "Media Analytics",
    "SpotReview",
    "SignalGuard",
    "Investigation",
    "Validation",
    "Reporting",
]
presets = {
    "Complete analysis": N[2:5],
    "Weekly report": N[2:5],
    "Reconciliation": [N[3]],
    "Device checks": [N[4]],
}


def next_due(day, h, m):
    d = datetime.now(ist)
    target = d.replace(hour=h, minute=m, second=0, microsecond=0) + timedelta(
        days=(day - d.weekday()) % 7
    )
    return (target if target > d else target + timedelta(days=7)).timestamp()


def event(c, j, name, status, detail=""):
    c.execute(
        events.insert().values(
            id=uid(),
            scope=j["scope"],
            run=j["id"],
            node=name,
            status=status,
            detail=detail,
            created=now(),
        )
    )


def enqueue(c, s, actor, role, preset, end, trigger="Manual", key=None):
    lock(c, "queue" + s)
    assert preset in presets
    rule = config(c, s)
    manifest = dict(
        end=end,
        start=period(end)[0],
        rules=rule,
        simulation=rows(c, sims, scope=s),
        dataset=one(c, datasets, id=s).name,
        version=s,
        model="MAD + Isolation Forest v2",
    )
    for x in rows(c, jobs, scope=s):
        if (key and x["dedup"] == key) or (
            not key
            and x["status"] in ["queued", "running"]
            and x["preset"] == preset
            and x["manifest"] == manifest
        ):
            return x["id"]
    ident = uid()
    j = dict(
        scope=s,
        id=ident,
        actor=actor,
        role=role,
        trigger=trigger,
        preset=preset,
        manifest=manifest,
        status="queued",
        lease=0,
        created=now(),
        updated=now(),
        dedup=key,
    )
    c.execute(jobs.insert().values(**j))
    if hosted:
        workspace = one(c, datasets, id=s).workspace
        for name in N[:2] + presets[preset] + N[5:]:
            put(
                c,
                checkpoints,
                scope=s,
                id=ident + name,
                run=ident,
                node=name,
                workspace=workspace,
                status="queued",
                inputs={"manifest": ident, "dataset": s},
                retries=0,
                lease=0,
            )
    event(c, j, N[0], "queued")
    log(c, s, actor, "Queued " + preset, ident)
    return ident


def tick(c):
    put(c, service, id="worker", value=now())
    for r in c.execute(
        select(schedules)
        .where(schedules.c.enabled == 1, schedules.c.due <= now())
        .limit(10)
        .with_for_update(skip_locked=True)
    ).mappings():
        enqueue(
            c,
            r.scope,
            r.actor,
            "Admin",
            r.id,
            one(c, datasets, id=r.scope).end_day,
            "Schedule",
            str(r.due) + r.id,
        )
        put(c, schedules, **{**r, "due": next_due(r.weekday, r.hour, r.minute)})
    priority = [jobs.c.created]
    if hosted and c.dialect.name == "postgresql":
        # Pop and lease commit together. A lost wake-up cannot lose the durable run.
        if c.exec_driver_sql("select to_regclass('pgmq.q_media_suite_jobs')").scalar():
            wanted = c.exec_driver_sql(
                "select message->>'run' from pgmq.pop('media_suite_jobs')"
            ).scalar()
            if wanted:
                priority.insert(0, (jobs.c.id == wanted).desc())
    j = (
        c.execute(
            select(jobs)
            .where(
                (jobs.c.status == "queued")
                | ((jobs.c.status == "running") & (jobs.c.lease < now()))
            )
            .order_by(*priority)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        .mappings()
        .first()
    )
    if j:
        job = dict(j)
        job.update(
            status="running",
            lease=now() + (310 if hosted else 30),
            token=uid(),
            updated=now(),
        )
        put(c, jobs, **job)
        return job


def merge(a, b):
    return {**a, **b}


class State(TypedDict):
    job: dict
    outputs: Annotated[dict, merge]


def calculate(name, state):
    j = state["job"]
    s = j["scope"]
    m = j["manifest"]
    end = m["end"]
    r = m["rules"]
    o = state["outputs"]
    if name == N[0]:
        if j["role"] not in ("Admin", "Analyst"):
            raise PermissionError()
        return dict(branches=presets[j["preset"]], period=[m["start"], end])
    if name == N[1]:
        with engine.connect() as c:
            return dict(counts=one(c, datasets, id=s).counts)
    if name == N[2]:
        with engine.connect() as c:
            a = analytics(c, s, end)
            p = analytics(c, s, end, {"prime": True})
            if not a["total"]:
                return dict(error="Upload playout logs for this week.")
            return dict(
                total=a["total"],
                days=a["days"],
                previous=a["previous"]["days"],
                prime=dict(list(p["brands"].items())[:5]),
                evidence=a["bindings"],
            )
    if name == N[3]:
        with engine.connect() as c:
            a = check(c, s, end, r)
        return {
            **{k: v for k, v in a.items() if k != "items"},
            "evidence": [x for x in a["items"] if x["reasons"]],
        }
    if name == N[4]:
        a = signals.__wrapped__(
            s, end, r["band"], json.dumps(m["simulation"]) if m["simulation"] else ""
        )
        return {k: v for k, v in a.items() if k not in ["series", "flags"]}
    if name == N[5]:
        refs = [
            x["id"]
            for x in o.get(N[3], {}).get("evidence", [])
            + o.get(N[4], {}).get("alerts", [])
        ]
        with engine.connect() as c:
            links = [x["id"] for x in rows(c, cases, scope=s) if x["ref"] in refs]
        return dict(
            links=links,
            refs=refs,
            assessment="No supporting link found between device activity and bookings.",
            actions=[
                "Check approved creative and transmission records.",
                "Check programme events, gaps and duplicate uploads.",
            ],
        )
    if name == N[6]:
        failures = []
        missing = []
        with engine.connect() as c:
            for node in o[N[0]]["branches"]:
                a = o[node]
                if a.get("error"):
                    missing.append(node + " · " + a["error"])
                    continue
                if node == N[2]:
                    ok = (
                        sum(a["days"].values())
                        == a["total"]
                        == c.scalar(
                            selection(spot, s, end).with_only_columns(
                                func.count(spot.c.id)
                            )
                        )
                    )
                elif node == N[3]:
                    ok = sum(a["counts"].values()) == a["booked"] == c.scalar(
                        selection(book, s, end).with_only_columns(func.count(book.c.id))
                    ) and a["booked"] == a["matched"] + len(
                        {x["id"] for x in a["evidence"]}
                    )
                else:
                    ok = all(
                        x["id"] in o[N[5]]["refs"] and x["time"] in x["id"]
                        for x in a["alerts"]
                    ) and (
                        not a["devices"]
                        or a["healthy"] + a["flagged"]
                        == c.scalar(
                            select(func.count(device.c.id)).where(device.c.scope == s)
                        )
                    )
                if not ok:
                    failures.append(node)
        return dict(
            status="Blocked"
            if failures or len(missing) == len(o[N[0]]["branches"])
            else "Incomplete"
            if missing
            else "Validated",
            missing=missing,
            failed=failures,
        )
    if name == N[7]:
        facts = dict(
            spots=o.get(N[2], {}).get("total"),
            exceptions=o.get(N[3], {}).get("review"),
            alerts=len(o[N[4]]["alerts"])
            if N[4] in o and not o[N[4]].get("error")
            else None,
        )
        reply = generate(s, j["role"], m, facts=facts)
        focus = reply.payload.get("focus", "bookings")
        statements = {
            "bookings": f"{facts['exceptions']} bookings need review."
            if facts["exceptions"] is not None
            else "",
            "signal": f"{facts['alerts']} market alerts require investigation."
            if facts["alerts"] is not None
            else "",
            "advertising": f"Playout logs contain {facts['spots']:,} observed spots."
            if facts["spots"] is not None
            else "",
        }
        summary = " ".join(
            statements[k]
            for k in sorted(statements, key=lambda k: k != focus)
            if statements[k]
        )
        return dict(
            summary=summary,
            facts=facts,
            mode=reply.mode,
            reason=reply.reason,
            model=reply.model,
            focus=reply.payload.get("focus", ""),
            generated=stamp(now()),
        )


def active(c, j):
    return c.execute(
        select(jobs)
        .filter_by(scope=j["scope"], id=j["id"], status="running", token=j["token"])
        .with_for_update()
    ).first()


def node(name):
    def run(state: State):
        j = state["job"]
        s = j["scope"]
        key = j["id"] + name
        # A serverless resume already loaded committed outputs for this run.
        if name in state["outputs"]:
            return dict(outputs={name: state["outputs"][name]})
        with engine.begin() as c:
            if not active(c, j):
                raise InterruptedError()
            old = one(c, tasks, id=key, scope=s)
            if old:
                return dict(outputs={name: old.result})
            if hosted:
                cp = one(c, checkpoints, id=key, scope=s)
                if cp.retries >= num("AGENT_MAX_RETRIES", 3) and cp.started:
                    raise RuntimeError("Retry budget exhausted")
                c.execute(
                    checkpoints.update()
                    .filter_by(scope=s, id=key)
                    .values(
                        status="running",
                        token=j["token"],
                        lease=j["lease"],
                        started=now(),
                        retries=cp.retries + int(bool(cp.started)),
                        error=None,
                    )
                )
            event(c, j, name, "running")
        start = now()
        for attempt in range(1 if hosted else num("AGENT_MAX_RETRIES", 3) + 1):
            try:
                result = calculate(name, state)
                if now() - start > num("AGENT_TIMEOUT_SECONDS", 120):
                    raise TimeoutError()
                break
            except OperationalError:
                if hosted or attempt >= num("AGENT_MAX_RETRIES", 3) or name == N[7]:
                    raise
                time.sleep(0.15 * 2**attempt)
            except Exception:
                if hosted or name not in N[2:5]:
                    raise
                traceback.print_exc()
                result = dict(error="Check input data and retry this analysis.")
                break
        with engine.begin() as c:
            if not active(c, j):
                raise InterruptedError()
            put(c, tasks, id=key, scope=s, run=j["id"], node=name, result=result)
            if hosted:
                c.execute(
                    checkpoints.update()
                    .filter_by(scope=s, id=key)
                    .values(
                        status="partial" if result.get("error") else "completed",
                        output=key,
                        finished=now(),
                        lease=0,
                        error=result.get("error"),
                    )
                )
            event(
                c,
                j,
                name,
                "partial" if result.get("error") else "completed",
                result.get("error") or f"{now() - start:.2f}s · attempt {attempt + 1}",
            )
        return dict(outputs={name: result})

    return run


def build(preset, stop=None):
    graph = StateGraph(State)
    for name in N[:2] + presets[preset] + N[5:]:
        graph.add_node(name, node(name))
    graph.add_edge(START, N[0])
    graph.add_edge(N[0], N[1])
    for name in presets[preset]:
        graph.add_edge(N[1], name)
    graph.add_edge(presets[preset], N[5])
    graph.add_edge(N[5], N[6])
    graph.add_edge(N[6], N[7])
    graph.add_edge(N[7], END)
    return graph.compile(interrupt_after=stop)


def bounded(j):
    """Replay completed LangGraph nodes from SQL, execute one outstanding superstep."""
    s, key = j["scope"], j["id"]
    with engine.connect() as c:
        saved = {r["node"]: r["result"] for r in rows(c, tasks, scope=s, run=key)}
        done = set(saved)
        account = one(c, users, id=j["actor"])
        workspace = one(c, datasets, id=s).workspace
    stages = [[N[0]], [N[1]], presets[j["preset"]], [N[5]], [N[6]], [N[7]]]
    stop = next((stage for stage in stages if not set(stage) <= done), None)
    try:
        if not account or account.memberships.get(workspace) not in (
            "Admin",
            "Analyst",
        ):
            raise PermissionError()
        output = build(j["preset"], stop).invoke(
            dict(job=j, outputs=saved), {"max_concurrency": 3}
        )["outputs"]
        status = "queued"
        if N[7] in output:
            status = {
                "Validated": "waiting_for_review",
                "Incomplete": "partial",
                "Blocked": "failed",
            }[output[N[6]]["status"]]
    except InterruptedError:
        return
    except Exception as exc:
        with engine.begin() as c:
            if not active(c, j):
                return
            failed = [
                r
                for r in rows(c, checkpoints, scope=s, run=key)
                if r["status"] == "running"
            ]
            retry = (
                bool(failed)
                and not isinstance(exc, PermissionError)
                and all(r["retries"] < num("AGENT_MAX_RETRIES", 3) for r in failed)
            )
            status = "queued" if retry else "failed"
            c.execute(
                checkpoints.update()
                .filter_by(scope=s, run=key, status="running")
                .values(
                    status=status, error=type(exc).__name__, lease=0, finished=now()
                )
            )
            c.execute(
                jobs.update()
                .filter_by(scope=s, id=key)
                .values(status=status, updated=now(), lease=0)
            )
            event(c, j, "Analysis", status, type(exc).__name__)
        return
    with engine.begin() as c:
        if not active(c, j):
            return
        if N[7] in output:
            put(
                c,
                reports,
                id=key,
                scope=s,
                status="Draft",
                payload=dict(manifest=j["manifest"], results=output),
                created=now(),
            )
            event(c, j, "Analysis", status)
            log(c, s, j["actor"], "Analysis", key, "running", status)
        c.execute(
            jobs.update()
            .filter_by(scope=s, id=key)
            .values(status=status, updated=now(), lease=0, token=None)
        )


def execute(j):
    done = threading.Event()

    def heartbeat():
        while not done.wait(5):
            with engine.begin() as c:
                put(c, service, id="worker", value=now())
                c.execute(
                    jobs.update()
                    .filter_by(id=j["id"], token=j["token"])
                    .values(lease=now() + 30)
                )

    threading.Thread(target=heartbeat, daemon=True).start()
    try:
        output = build(j["preset"]).invoke(
            dict(job=j, outputs={}),
            {"max_concurrency": num("AGENT_MAX_CONCURRENT_TASKS", 3)},
        )["outputs"]
        status = {
            "Validated": "waiting_for_review",
            "Incomplete": "partial",
            "Blocked": "failed",
        }[output[N[6]]["status"]]
    except InterruptedError:
        return
    except Exception:
        traceback.print_exc()
        output = None
        status = "failed"
    finally:
        done.set()
    with engine.begin() as c:
        if not active(c, j):
            return
        if output:
            put(
                c,
                reports,
                id=j["id"],
                scope=j["scope"],
                status="Draft",
                payload=dict(manifest=j["manifest"], results=output),
                created=now(),
            )
        c.execute(
            jobs.update()
            .filter_by(id=j["id"], scope=j["scope"])
            .values(status=status, updated=now())
        )
        event(c, j, "Analysis", status)
        log(c, j["scope"], j["actor"], "Analysis", j["id"], "running", status)
