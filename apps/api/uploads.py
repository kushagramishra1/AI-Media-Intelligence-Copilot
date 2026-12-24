import csv, zipfile, hashlib
from io import BytesIO, StringIO
from .db import *
from .exports import sheet

fields = {
    "bookings": "booking_id campaign_id brand_id channel_id creative_id scheduled_start duration_seconds",
    "playouts": "spot_id booking_id campaign_id brand_id channel_id creative_id actual_start duration_seconds source_id",
    "telemetry": "bucket_start market_id event_count duplicate_count batch_id",
    "devices": "device_id last_seen expected_interval duplicate_count event_count",
}
examples = {
    "bookings": [
        "X-1",
        "Launch",
        "Veyo",
        "Orbit Hindi",
        "VC1",
        "2026-12-07T20:30:00",
        30,
    ],
    "playouts": [
        "Log-1",
        "X-1",
        "Launch",
        "Veyo",
        "Orbit Hindi",
        "VC1",
        "2026-12-07T20:30:00",
        20,
        "feed",
    ],
    "telemetry": ["2026-12-07T20:30:00", "Market 01", 500, 0, "batch1"],
    "devices": ["D1", "2026-12-07T20:30:00", 60, 0, 32],
}


def templates():
    for k, h in fields.items():
        for fmt in ["csv", "xlsx"]:
            (root / "samples" / f"{k}.{fmt}").write_bytes(
                sheet([h.split(), examples[k]], fmt)
            )
    (root / "samples" / "invalid.csv").write_bytes(
        sheet([fields["bookings"].split(), examples["bookings"][:-1] + [-1]], "csv")
    )


def parse(kind, name, raw, mapping):
    if len(raw) > 5000000 or any(x in name for x in ["..", "/", "\\"]):
        raise ValueError()
    if name.lower().endswith(".csv"):
        reader = csv.reader(StringIO(raw.decode("utf-8-sig")), strict=True)
    elif name.lower().endswith(".xlsx"):
        from openpyxl import load_workbook

        with zipfile.ZipFile(BytesIO(raw)) as z:
            if sum(x.file_size for x in z.infolist()) > 30000000 or any(
                x.endswith(".bin") or "externalLinks" in x or ".." in x
                for x in z.namelist()
            ):
                raise ValueError()
        wb = load_workbook(BytesIO(raw), read_only=True, keep_links=False)
        reader = wb.active.values
    else:
        raise ValueError()
    headers = list(next(reader))
    if (
        len(headers) > 40
        or len(set(headers)) != len(headers)
        or any(not isinstance(h, str) or len(h) > 80 for h in headers)
    ):
        raise ValueError()
    keys = fields[kind].split()
    out = []
    errors = []
    seen = set()
    preview = []
    for i, row in enumerate(reader, 2):
        if i > 20001:
            raise ValueError()
        if i < 7:
            preview.append(list(row))
        try:
            if len(row) != len(headers):
                raise ValueError()
            source = {
                k: str(v if v is not None else "").strip() for k, v in zip(headers, row)
            }
            values = [source.get(mapping.get(k, k), "") for k in keys]
            if any(
                len(v) > 100
                or v.startswith(("=", "+", "-", "@"))
                or any(ord(ch) < 32 for ch in v)
                for v in values
            ):
                raise ValueError()

            def dt(v):
                t = datetime.fromisoformat(v)
                return (
                    t.astimezone(ist).replace(tzinfo=None) if t.tzinfo else t
                ).isoformat(timespec="seconds")

            if kind in ("bookings", "playouts"):
                ident = values.pop(0)
                booking = values.pop(0) if kind == "playouts" else ""
                if not all(values):
                    raise ValueError()
                campaign, brand, channel, creative, start, duration, *src = values
                if not 0 < int(duration) <= 3600:
                    raise ValueError()
                r = dict(
                    id=ident,
                    campaign=campaign,
                    brand=brand,
                    channel=channel,
                    creative=creative,
                    start=dt(start),
                    duration=int(duration),
                    source=name,
                    row_num=i,
                )
                if src:
                    r.update(
                        booking=booking,
                        source=src[0],
                        market="Unspecified",
                        genre="Unspecified",
                    )
            elif kind == "telemetry":
                t, market, n, dup, batch = values
                if (
                    not market
                    or not 0 <= int(n) < 2**31
                    or not 0 <= int(dup or 0) < 2**31
                    or dt(t)[-2:] != "00"
                ):
                    raise ValueError()
                r = dict(
                    id=market + " " + dt(t),
                    minute=dt(t),
                    market=market,
                    count=int(n),
                    duplicates=int(dup or 0),
                    batch=batch or name,
                )
            else:
                ident, t, interval, dup, n = values
                r = dict(
                    id=ident,
                    delay=max(
                        0,
                        int(
                            (
                                datetime.now(ist).replace(tzinfo=None)
                                - datetime.fromisoformat(dt(t))
                            ).total_seconds()
                        ),
                    ),
                    interval=int(interval),
                    duplicates=int(dup or 0),
                    rate=int(n),
                )
                if r["interval"] < 1 or min(r["rate"], r["duplicates"]) < 0:
                    raise ValueError()
            if not r["id"] or r["id"] in seen:
                raise ValueError()
            seen.add(r["id"])
            out.append(r)
        except Exception:
            if len(errors) < 30:
                errors.append(
                    f"Row {i} · Check mapping, unique IDs, ISO dates, units and unsafe values."
                )
    if not out and not errors:
        errors.append("No records.")
    return out, dict(
        headers=headers, fields=keys, errors=errors, preview=preview, valid=len(out)
    )


def publish(c, parent, actor, kind, name, raw, mapping, data):
    from .graph import enqueue

    workspace = parent.workspace if parent.id != "demo" or hosted else "uploads"
    digest = hashlib.sha256(
        raw + repr(sorted(mapping.items())).encode() + kind.encode()
    ).hexdigest()
    lock(c, "import" + workspace)
    for previous in rows(c, datasets, workspace=workspace):
        if previous["digest"] == digest and (
            previous["id"] == parent.id
            or previous["name"].split(" / ")[-1] == parent.id[:8]
        ):
            return previous["id"]
    s = uid()
    c.execute(
        datasets.insert().values(
            id=s,
            name=name + " / " + parent.id[:8],
            workspace=workspace,
            digest=digest,
            created=now(),
        )
    )
    counts = {}
    dates = []
    for k, t in zip(fields, [book, spot, bucket, device]):
        if k == kind:
            bulk(c, t, [dict(scope=s, **r) for r in data])
        elif parent.id != "demo":
            from sqlalchemy import literal

            c.execute(
                t.insert().from_select(
                    t.c.keys(),
                    select(literal(s), *list(t.c)[1:]).where(t.c.scope == parent.id),
                )
            )
        from sqlalchemy import func

        counts[k] = c.scalar(select(func.count(t.c.id)).where(t.c.scope == s))
        if counts[k] and k != "devices":
            dates.append(
                c.scalar(
                    select(
                        func.max(t.c.minute if k == "telemetry" else t.c.start)
                    ).where(t.c.scope == s)
                )[:10]
            )
    end = max(dates) if dates else str(datetime.now(ist).date())
    c.execute(
        datasets.update().where(datasets.c.id == s).values(counts=counts, end_day=end)
    )
    c.execute(
        imports.insert().values(
            scope=s,
            id=uid(),
            actor=actor,
            kind=kind,
            digest=digest,
            mapping=mapping,
            errors=[],
            created=now(),
        )
    )
    log(c, s, actor, "Imported " + kind, s)
    if parent.id != "demo":
        for x in rows(c, schedules, scope=parent.id):
            put(c, schedules, **{**x, "scope": s, "enabled": 0})
            if x["on_import"]:
                enqueue(
                    c, s, actor, "Analyst", x["id"], end, "Import", digest + x["id"]
                )
    return s


if __name__ == "__main__":
    templates()
