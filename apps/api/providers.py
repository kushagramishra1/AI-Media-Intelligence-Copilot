import hashlib, json, random, time, httpx
from typing import Literal
from pydantic import BaseModel, ConfigDict
from .db import *


class Plan(BaseModel):
    model_config = ConfigDict(extra="forbid")
    metric: Literal["brands", "daily", "short", "device", "spike", "unsupported"]


class Summary(BaseModel):
    model_config = ConfigDict(extra="forbid")
    focus: Literal["advertising", "bookings", "signal"]


class Reply(BaseModel):
    mode: str = "Guided offline"
    model: str = ""
    reason: str = ""
    payload: dict = {}
    models: list[str] = []
    tokens: int = 0
    cached: bool = False
    latency: int = 0


def policy(s, p):
    with engine.connect() as c:
        r = config(c, s)
    if yes("FORCE_GUIDED_OFFLINE") or r["provider"] == "guided":
        return False
    if p == "groq":
        return (
            r["provider"] == "groq"
            and s == "demo"
            and yes("CLOUD_AI_ENABLED")
            and bool(env("GROQ_API_KEY"))
        )
    return not hosted and yes("OLLAMA_ENABLED", "true")


def stats(c, s):
    calls = (
        c.execute(
            select(usage).where(
                usage.c.created >= now() - 86400, usage.c.provider == "groq"
            )
        )
        .mappings()
        .all()
    )
    today = [
        x
        for x in calls
        if datetime.fromtimestamp(x.created, ist).date() == datetime.now(ist).date()
    ]
    minute = [x for x in calls if x.created > now() - 60]
    return dict(
        requests=len(today),
        tokens=sum(x.tokens for x in today),
        remaining=[
            num("GROQ_MAX_REQUESTS_PER_MINUTE", 8) - len(minute),
            num("GROQ_DAILY_REQUEST_BUDGET", 80) - len(today),
            num("GROQ_TOKENS_PER_MINUTE", 6000) - sum(x.tokens for x in minute),
            num("GROQ_DAILY_TOKEN_BUDGET", 120000) - sum(x.tokens for x in today),
        ],
        key="Key configured" if env("GROQ_API_KEY") else "Key missing",
        recent=[
            dict(r)
            for r in c.execute(
                select(usage)
                .where(usage.c.scope == s)
                .order_by(usage.c.created.desc())
                .limit(10)
            ).mappings()
        ],
    )


def request(s, p, model, path, deadline, data=None):
    # The shared SQL admission lock limits concurrent calls across functions.
    # Wait briefly for a free slot, then fall back within the interaction deadline.
    until = min(deadline, now() + 2)
    while True:
        try:
            return admitted_request(s, p, model, path, deadline, data)
        except ValueError as error:
            if str(error) != "busy" or now() + 0.25 >= until:
                raise
            time.sleep(random.uniform(0.12, 0.25))


def admitted_request(s, p, model, path, deadline, data=None):
    if not policy(s, p):
        raise ValueError("policy")
    cloud = p == "groq"
    ident = uid()
    start = now()
    url = (
        "https://api.groq.com/openai/v1"
        if cloud
        else env("OLLAMA_BASE_URL", "http://127.0.0.1:11434")
    )
    if not cloud and httpx.URL(url).host not in (
        "localhost",
        "127.0.0.1",
        "host.docker.internal",
        "ollama",
    ):
        raise ValueError()
    headers = {"Authorization": "Bearer " + env("GROQ_API_KEY")} if cloud else {}
    tokens = 900 if data else 0
    with engine.begin() as c:
        lock(c, "quota")
        if (one(c, service, id=p) or {}).get("value", 0) > now():
            raise ValueError("cooldown")
        if cloud:
            a, b, d, e = stats(c, s)["remaining"]
            if min(a, b) < 1 or min(d, e) < tokens:
                raise ValueError("budget")
        if (
            c.execute(
                select(func.count())
                .select_from(usage)
                .where(usage.c.status == "pending", usage.c.created > start - 30)
            ).scalar()
            >= 3
        ):
            raise ValueError("busy")
        c.execute(
            usage.insert().values(
                id=ident,
                scope=s,
                provider=p,
                model=model,
                tokens=tokens,
                created=start,
                status="pending",
            )
        )
    status = "Unavailable"
    pause = 0
    try:
        left = deadline - now()
        if left < 0.1 or not policy(s, p):
            raise ValueError()
        with httpx.Client(
            timeout=min(
                left, num("AI_HEALTH_TIMEOUT_SECONDS", 2) if not data else left
            ),
            trust_env=False,
        ) as client:
            response = client.request(
                "POST" if data else "GET", url + path, headers=headers, json=data
            )
        if response.status_code == 429:
            pause = max(1, int(float(response.headers.get("Retry-After", "60"))))
        response.raise_for_status()
        body = response.json()
        tokens = body.get("usage", {}).get("total_tokens", tokens)
        if now() > deadline:
            raise ValueError()
        status = "Received"
        return body
    except httpx.ConnectError:
        pause = 15
        raise
    finally:
        with engine.begin() as c:
            c.execute(
                usage.update()
                .where(usage.c.id == ident)
                .values(
                    status=status, tokens=tokens, latency=int(1000 * (now() - start))
                )
            )
            if pause:
                put(c, service, id=p, value=now() + pause)


from sqlalchemy import func


def generate(s, role, context, question="", facts=None, test=False):
    start = now()
    # Hosted requests include remote SQL policy, quota and usage transactions.
    deadline = start + num("AI_INTERACTION_DEADLINE_SECONDS", 50 if hosted else 20)
    with engine.connect() as c:
        r = config(c, s)
    reply = Reply()
    for p in ("groq",) if hosted else ("groq", "ollama"):
        cloud = p == "groq"
        if (cloud and question) or not policy(s, p):
            continue
        model = (
            (
                env("GROQ_REASONING_MODEL", "openai/gpt-oss-120b")
                if yes("GROQ_REASONING_ENABLED") and facts and not test
                else env("GROQ_MODEL", "openai/gpt-oss-20b")
            )
            if cloud
            else r["model"]
        )
        schema = Plan if question else Summary
        payload = question or {
            k: v
            for k, v in (facts or {"spots": 1}).items()
            if k in ("spots", "exceptions", "alerts") and type(v) == int
        }
        prompt = (
            "Choose one valid JSON object. Return only JSON matching "
            + json.dumps(schema.model_json_schema())
            + " Input "
            + json.dumps(payload)
        )
        key = hashlib.sha256(
            repr((p, role, model, context, r["version"], prompt, "en-IN-v1")).encode()
        ).hexdigest()
        with engine.connect() as c:
            old = one(c, cache, scope=s, id=key)
            if (
                not test
                and old
                and old.created > now() - num("AI_CACHE_TTL_SECONDS", 300)
                and policy(s, p)
            ):
                with engine.begin() as tx:
                    log(tx, s, "Provider", "Cache hit", model)
                return Reply(**old.payload, cached=True)
        for attempt in range(1 + min(1, num("AI_MAX_RETRIES", 1))):
            try:
                tags = request(
                    s, p, model, "/models" if cloud else "/api/tags", deadline
                )
                names = (
                    [m["id"] for m in tags["data"] if m.get("active", True)]
                    if cloud
                    else [
                        m["name"]
                        for m in tags["models"]
                        if "cloud" not in m["name"].lower()
                        and not m.get("remote_model")
                        and not m.get("remote_host")
                    ]
                )
                reply.models = names
                if model not in names:
                    raise ValueError()
                args = dict(
                    model=model,
                    messages=[dict(role="user", content=prompt)],
                    stream=False,
                )
                if cloud:
                    args.update(
                        response_format={"type": "json_object"},
                        max_completion_tokens=512,
                    )
                else:
                    args.update(
                        format=schema.model_json_schema(),
                        think=False,
                        options=dict(num_predict=256),
                    )
                body = request(
                    s,
                    p,
                    model,
                    "/chat/completions" if cloud else "/api/chat",
                    deadline,
                    args,
                )
                valid = schema.model_validate_json(
                    (body["choices"][0] if cloud else body)["message"]["content"]
                )
                if not policy(s, p) or now() > deadline:
                    break
                answer = Reply(
                    mode="Cloud AI" if cloud else "Local AI",
                    model=model,
                    models=names if test else [],
                    payload=valid.model_dump(),
                    tokens=body.get("usage", {}).get(
                        "total_tokens", body.get("eval_count", 0)
                    ),
                    latency=int(1000 * (now() - start)),
                    reason=reply.reason,
                )
                with engine.begin() as c:
                    if not test:
                        put(
                            c,
                            cache,
                            scope=s,
                            id=key,
                            created=now(),
                            payload=answer.model_dump(exclude={"cached"}),
                        )
                    log(c, s, "Provider", "Validated response", model)
                return answer
            except httpx.HTTPStatusError as e:
                if (
                    e.response.status_code >= 500
                    and not attempt
                    and now() + 1 < deadline
                    and num("AI_MAX_RETRIES", 1) > 0
                ):
                    time.sleep(random.uniform(0.05, 0.2))
                    continue
            except Exception:
                pass
            reply.reason = (
                "Cloud" if cloud else "Local"
            ) + " AI unavailable. Data checks remain active."
            break
    return reply
