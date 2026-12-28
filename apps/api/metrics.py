from .db import *
from collections import Counter, defaultdict
from datetime import date, timedelta
from sqlalchemy import func
from functools import lru_cache


def period(end, days=7):
    d = date.fromisoformat(end)
    return str(d - timedelta(days=days - 1)), str(d + timedelta(days=1))


def selection(t, s, end):
    a, b = period(end)
    return select(t).where(t.c.scope == s, t.c.start >= a, t.c.start < b)


def analytics(c, s, end, filters=None, logs=False):
    filters = filters or {}

    def query(e):
        q = selection(spot, s, e)
        for key in ("market", "genre", "channel", "brand"):
            if filters.get(key):
                q = q.where(spot.c[key] == filters[key])
        if filters.get("prime"):
            q = q.where(
                func.substr(spot.c.start, 12, 5) >= "19:00",
                func.substr(spot.c.start, 12, 5) < "23:00",
            )
        return q

    def group(q, k):
        return dict(
            c.execute(
                q.with_only_columns(k, func.count())
                .group_by(k)
                .order_by(func.count().desc(), k)
            ).all()
        )

    def series(e):
        q = query(e)
        day = func.substr(spot.c.start, 1, 10)
        daily = group(q, day)
        return dict(
            days=dict(sorted(daily.items())),
            brands=group(q, spot.c.brand),
            total=sum(daily.values()),
        )

    prev = str(date.fromisoformat(end) - timedelta(days=7))
    q = query(end)
    sql = (
        q.with_only_columns(spot.c.brand, func.count())
        .group_by(spot.c.brand)
        .order_by(func.count().desc(), spot.c.brand)
        .compile()
    )
    out = dict(
        **series(end),
        previous=series(prev),
        query=str(sql),
        bindings=sql.params,
        period=period(end)[0] + " – " + end,
        prior=period(prev)[0] + " – " + prev,
        filters=filters,
    )
    if logs:
        out["logs"] = [
            dict(x) for x in c.execute(q.order_by(spot.c.start).limit(200)).mappings()
        ]
        out["options"] = {
            k: list(group(selection(spot, s, end), spot.c[k]))
            for k in ("brand", "channel", "genre", "market")
        }
    return out


def norm(x):
    return "".join(ch for ch in (x or "").casefold() if ch.isalnum()).replace(
        "hindiHD".lower(), "hindi"
    )


def reconcile(books, spots, rule):
    direct = defaultdict(list)
    loose = defaultdict(list)
    for p in spots:
        if p["booking"]:
            direct[norm(p["booking"])].append(p)
        else:
            loose[norm(p["brand"])].append(p)
            loose[norm(p["campaign"])].append(p)

    def delta(b, p):
        return abs(
            (
                datetime.fromisoformat(p["start"]) - datetime.fromisoformat(b["start"])
            ).total_seconds()
        )

    claims = Counter()
    choices = {}
    for b in books:
        ps = direct[norm(b["id"])]
        if not ps:
            pool = {
                p["id"]: p
                for k in ["brand", "campaign"]
                for p in loose[norm(b[k])]
                if delta(b, p) <= 3600
                and (
                    not p["campaign"]
                    or not b["campaign"]
                    or norm(p["campaign"]) == norm(b["campaign"])
                )
            }
            if pool:

                def rank(p):
                    return (
                        sum(
                            norm(b[k]) != norm(p[k])
                            for k in ("channel", "creative", "brand", "campaign")
                        ),
                        delta(b, p),
                    )

                best = min(map(rank, pool.values()))
                ps = [p for p in pool.values() if rank(p) == best]
        claims.update(p["id"] for p in ps)
        choices[b["id"]] = ps
    out = []
    for b in books:
        ps = choices[b["id"]]
        p = ps[0] if ps else None
        reasons = []
        if not p:
            reasons = ["Missing log"]
        else:
            if len(ps) > 1 or claims[p["id"]] > 1:
                reasons.append("Duplicate")
            reasons.extend(
                k.title()
                for k in ("brand", "campaign", "channel", "creative")
                if norm(b[k]) != norm(p[k])
            )
            if abs(b["duration"] - p["duration"]) > rule["duration"]:
                reasons.append("Duration mismatch")
            if delta(b, p) > rule["timing"] * 60:
                reasons.append("Timing")
        out.append(
            dict(
                **b,
                observed=p if "Duplicate" not in reasons else None,
                candidates=ps,
                reasons=reasons,
                issue=reasons[0] if reasons else "Matched",
            )
        )
    return out


def check(c, s, end, rule):
    books = [
        dict(r)
        for r in c.execute(selection(book, s, end).order_by(book.c.id)).mappings()
    ]
    a, b = period(end)
    ps = [
        dict(r)
        for r in c.execute(
            select(spot).where(
                spot.c.scope == s,
                (
                    (spot.c.start >= str(date.fromisoformat(a) - timedelta(days=1)))
                    & (spot.c.start < str(date.fromisoformat(b) + timedelta(days=1)))
                )
                | spot.c.booking.in_(
                    selection(book, s, end).with_only_columns(book.c.id)
                ),
            )
        ).mappings()
    ]
    if not books or not ps:
        return dict(
            error="Upload "
            + ("bookings" if not books else "playouts")
            + " for this period.",
            items=[],
            booked=len(books) or None,
        )
    results = reconcile(books, ps, rule)
    counts = Counter(x["issue"] for x in results)
    n = len(books)
    m = counts["Matched"]
    return dict(
        items=results,
        counts=dict(counts),
        matched=m,
        booked=n,
        review=n - m,
        rate=round(m * 100 / n, 1),
        extra=len(ps) - len({p["id"] for r in results for p in r["candidates"]}),
    )


@lru_cache(maxsize=12)
def measurements(s, end, timing, duration):
    with engine.connect() as c:
        return check(c, s, end, dict(timing=timing, duration=duration))


def match(s, end, r):
    return measurements(s, end, r["timing"], r["duration"])


def health(devices):
    flags = []
    for x in devices:
        reasons = [
            k
            for k, v in [
                ("Stale", x["delay"] > 2 * x["interval"]),
                ("Duplicate", x["duplicates"]),
                ("Event rate", x["rate"] > 500),
            ]
            if v
        ]
        if reasons:
            flags.append(
                dict(
                    **x,
                    reasons=reasons,
                    severity="High" if x["delay"] > 5 * x["interval"] else "Medium",
                )
            )
    n = len(devices)
    return dict(
        devices=n or None,
        healthy=n - len(flags) if n else None,
        flagged=len(flags) if n else None,
        high=sum(x["severity"] == "High" for x in flags) if n else None,
        flags=flags,
    )


def detect(data, end, band, truth=None):
    import numpy as np
    from sklearn.ensemble import IsolationForest
    from sklearn.metrics import precision_recall_fscore_support, confusion_matrix

    history = defaultdict(list)
    current = {}
    for r in data:
        d = r["minute"][:10]
        m = r["minute"][11:16]
        if d < end and r["count"] is not None:
            history[m].append(r["count"])
        if d == end:
            current[m] = r
    if not current:
        return dict(error="Upload telemetry for this date.", alerts=[], series=[])
    points = []
    alerts = []
    features = []
    training = []
    market = next(iter(current.values()))["market"]
    for m in sorted(set(history) | set(current)):
        r = current.get(m, {})
        val = r.get("count")
        past = np.array(sorted(history[m]))
        lo = hi = None
        score = 0
        if len(past) >= 7:
            mid = int(np.median(past))
            mad = max(1, int(np.median(abs(past - mid))))
            lo = max(0, mid - band * mad)
            hi = mid + band * mad
            training.extend(((past - mid) / mad).tolist())
            if val is not None:
                score = (val - mid) / mad
        features.append(score)
        points.append([m, val, lo, hi])
        kind = (
            "Missing data"
            if val is None
            else "Duplicate records"
            if r.get("duplicates")
            else ("Event spike" if score > 0 else "Event drop")
            if abs(score) > band
            else ""
        )
        if kind:
            alerts.append(
                dict(
                    id=market + " " + end + " " + m,
                    time=m,
                    market=market,
                    issue=kind,
                    observed=val,
                    lo=lo,
                    hi=hi,
                    severity="High"
                    if abs(score) > band
                    else "Medium"
                    if val is None
                    else "Low",
                    source=r.get("batch", "No bucket"),
                    index=len(points) - 1,
                )
            )
    if training:
        # Continuous readings can fall between the discrete levels seen in
        # history. Smooth by a fraction of one MAD to avoid isolating these
        # normal intermediate readings. Use historical data only.
        rng = np.random.default_rng(42)
        baseline = np.asarray(training) + rng.normal(0, 0.25, len(training))
        model = IsolationForest(
            n_estimators=64, random_state=42, contamination="auto"
        ).fit(baseline.reshape(-1, 1))
        scores = -model.score_samples(np.array(features).reshape(-1, 1))
        for a in alerts:
            a["score"] = (
                round(float(scores[a["index"]]), 4)
                if a["observed"] is not None and a["lo"] is not None
                else None
            )
    alerts.sort(
        key=lambda a: (
            ["High", "Medium", "Low"].index(a["severity"]),
            -(a.get("score") or 0),
            a["time"],
        )
    )
    evaluation = {}
    if truth and training:
        labeled = [i for i, p in enumerate(points) if p[0] in truth]
        actual = [truth[points[i][0]] for i in labeled]
        if not labeled:
            return dict(
                alerts=alerts, series=points, market=market, evaluation={}, warning=""
            )
        cutoff = np.quantile(-model.score_samples(baseline.reshape(-1, 1)), 0.995)
        detected = {a["time"] for a in alerts}
        for key, pred in [
            ("rules", [int(points[i][0] in detected) for i in labeled]),
            (
                "forest",
                [
                    int(
                        points[i][1] is not None
                        and points[i][2] is not None
                        and scores[i] > cutoff
                    )
                    for i in labeled
                ],
            ),
        ]:
            pr, re, f, _ = precision_recall_fscore_support(
                actual, pred, average="binary", zero_division=0
            )
            evaluation[key] = dict(
                precision=float(pr),
                recall=float(re),
                f1=float(f),
                matrix=confusion_matrix(actual, pred, labels=[0, 1]).tolist(),
            )
    return dict(
        alerts=alerts,
        series=points,
        market=market,
        evaluation=evaluation,
        warning=""
        if training
        else "At least seven prior days needed for expected ranges.",
    )


@lru_cache(maxsize=12)
def signals(s, end, band, simulation="", market=""):
    import json

    with engine.connect() as c:
        devices = sorted(rows(c, device, scope=s), key=lambda d: d["id"])
        dev = health(devices)
        dev["groups"] = [
            {k: v for k, v in health(devices[i::7]).items() if k != "flags"}
            for i in range(7)
        ]
        markets = (
            c.execute(
                select(bucket.c.market)
                .where(bucket.c.scope == s)
                .distinct()
                .order_by(bucket.c.market)
            )
            .scalars()
            .all()
        )
        market = market or (markets or [""])[0]
        a = str(date.fromisoformat(end) - timedelta(days=28))
        data = [
            dict(r)
            for r in c.execute(
                select(bucket).where(
                    bucket.c.scope == s,
                    bucket.c.market == market,
                    bucket.c.minute >= a,
                    bucket.c.minute < end + "Z",
                )
            ).mappings()
        ]
        truth = {
            r["id"][11:16]: r["incident"]
            for r in rows(c, labels, scope=s)
            if r["id"].startswith(end)
        }
        if simulation:
            data.extend(json.loads(simulation))
            truth = {}
        return dict(**dev, **detect(data, end, band, truth), markets=markets)
