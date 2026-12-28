import re
from typing import Literal
from .graph import *
from pydantic import BaseModel


class Intent(BaseModel):
    metric: str
    dimension: str = "brand"
    filters: dict = {}
    end: str
    compare: bool = True
    sort: str = "descending"
    limit: int = 5
    action: str = "read"
    chart: str = "bar"


def answer(c, u, end, question, context):
    q = question.lower()
    s = u.scope
    r = config(c, s)
    mode = "Guided offline"
    brand = context.get("brand", "")
    prime = context.get("prime", True)
    bid = re.search(r"\bb-\d+", q)
    if re.search(r"\b(reach|ratings?|roi|audience|unique viewers?)\b", q):
        metric = "reach"
    elif re.search(r"\b(approve|resolve|delete|mark reviewed|assign)\b", q):
        metric = "action"
    elif re.match(
        r"^\s*(?:(?:can|could|would) you )?(?:please )?"
        r"(?:(?:run|start|perform) (?:a |the )?(?:complete |full )?analysis"
        r"|complete analysis|reconcile bookings|(?:analyse|analyze) [^?]* and (?:draft|generate|create) "
        r"(?:a |the )?(?:management )?report"
        r"|(?:draft|generate|create|prepare|run) (?:a |the )?(?:management )?report)\b",
        q,
    ):
        metric = "run"
    elif re.search(r"\breports?\b", q):
        metric = "reports"
    elif bid:
        metric = "booking"
    elif re.search(r"\b(short|shorter|shortened|duration)\b", q):
        metric = "short"
    elif re.search(r"\b(spikes?|surges?|market 04|20:15)\b", q):
        metric = "spike"
    elif re.search(r"\b(devices?|high[ -]priority)\b", q):
        metric = "device"
    elif re.search(r"\b(by[ -]day|daily|per day|each day)\b", q):
        metric = "daily"
    elif re.search(r"\b(compare|previous|changed?|week[ -]over[ -]week)\b", q):
        metric = "compare"
    elif re.search(
        r"\b(brands?|prime[ -]time|advertising|advertisers?|ad spots?|most ads)\b", q
    ):
        metric = "brands"
        brand = ""
    else:
        plan = generate(s, u.role, [end, context], question=question)
        mode = plan.mode
        metric = plan.payload.get("metric", "unsupported")
    if "all day" in q:
        prime = False
    if "prime" in q:
        prime = True
    if "last week" in q:
        end = one(c, datasets, id=s).end_day
    intent = Intent(metric=metric, end=end)
    result = dict(
        mode=mode,
        metric=metric,
        end=end,
        query_id=uid(),
        brand=brand,
        prime=prime,
        source="Playout logs",
        text="Choose a suggested question or specify a brand, booking or signal.",
    )
    if metric == "reach":
        result.update(
            text="Reach is unavailable. Playout logs count observed spots and telemetry counts events. Neither identifies unique viewers or provides audience weights."
        )
    if metric == "action":
        result.update(
            text="Open the relevant record to check permissions, confirm changes or cancel. No changes made.",
            link="reports"
            if "approve" in q
            else "spotreview"
            if bid
            else "investigations",
        )
    if metric == "reports":
        result.update(
            text="Open Reports to see the latest drafts and approval status.",
            source="Run history",
            link="reports",
        )
    if metric == "run":
        if u.role not in ("Analyst", "Admin"):
            result.update(text="An Analyst or Admin can start an analysis.")
        else:
            intent.action = "analyse"
            result.update(
                run=enqueue(c, s, u.actor, u.role, "Complete analysis", end, "Copilot"),
                text="Analysis queued. Follow progress and review the draft.",
                link="agents",
            )
    if metric in ("brands", "daily", "compare"):
        names = c.scalars(
            select(spot.c.brand).where(spot.c.scope == s).distinct()
        ).all()
        explicit = next(
            (x for x in sorted(names, key=len, reverse=True) if x.lower() in q), None
        )
        brand = explicit or brand
        a = analytics(c, s, end, dict(prime=prime, brand=brand))
        best = next(iter(a["brands"]), "")
        if metric == "daily" and not brand and best:
            brand = best
            a = analytics(c, s, end, dict(prime=prime, brand=best))
        bars = a["days"] if metric == "daily" else dict(list(a["brands"].items())[:5])
        intent.dimension = "day" if metric == "daily" else "brand"
        intent.filters = a["filters"]
        value = a["brands"].get(best)
        prior = a["previous"]["brands"].get(best)
        msg = "No matching logs. Check the period or upload playouts."
        if value:
            msg = f"{best} {'led with' if not brand else 'recorded'} {value:,} spots"
            if prior:
                msg += f", {abs(value / prior - 1):.0%} {'above' if value >= prior else 'below'} the previous week ({prior:,})."
            else:
                msg += ". No prior comparison available."
        if metric == "compare" and prior:
            bars = {"Current": value, "Previous": prior}
        result.update(text=msg, bars=bars, analytics=a, brand=best, link="analytics")
    if metric in ("short", "booking"):
        a = match(s, end, r)
        found = [
            x
            for x in a["items"]
            if (
                x["id"].lower() == bid[0]
                if bid
                else x["observed"] and x["observed"]["duration"] < x["duration"]
            )
        ]
        msg = a.get("error", "No matching booking.")
        if found:
            x = found[0]
            p = x["observed"]
            msg = f"{x['id']} · {x['issue']}. Booked {x['duration']}s." + (
                f" Recorded {p['duration']}s."
                if p
                else " Verify the feed and reference."
            )
            if not bid:
                msg = f"{len(found)} ads shorter than booked. " + msg
        result.update(
            text=msg,
            source="Booking reconciliation",
            refs=[x["id"] for x in found],
            link="spotreview",
        )
    if metric in ("spike", "device"):
        g = signals(
            s,
            end,
            r["band"],
            json.dumps(rows(c, sims, scope=s)) if rows(c, sims, scope=s) else "",
        )
        a = next(
            (
                x
                for x in g["alerts"]
                if x["issue"] == "Event spike"
                and ("20:15" not in q or x["time"] == "20:15")
            ),
            None,
        )
        if metric == "device":
            result.update(
                text=f"{g['high']} high-priority devices. Check last seen and expected reporting intervals."
                if g["devices"]
                else "Upload device health records.",
                refs=[x["id"] for x in g["flags"] if x["severity"] == "High"],
            )
        elif a:
            result.update(
                text=f"{a['id']} IST · {a['observed']:,}/min vs {a['lo']:,}–{a['hi']:,} expected. Check programme events and duplicate batches.",
                refs=[a["id"]],
            )
        else:
            result.update(text="No matching spike in this scope.")
        result.update(link="signalguard", source="Telemetry")
    result["intent"] = intent.model_dump()
    return result
