from .db import *
from datetime import date, timedelta
import random

brands = ["Nilora Tea", "Veyo", "Mira Foods", "Arvo", "Luma"] + [
    f"Verda {i:02}" for i in range(27)
]
channels = ["Orbit Hindi", "Peak Tamil", "Vista Marathi"] + [
    f"Nova {i:02} " + ["Kannada", "Hindi", "Tamil", "Marathi"][i % 4] for i in range(20)
]


def seed(c, *, provision=False):
    lock(c, "seed")
    if not (demo or provision) or one(c, datasets, id="demo"):
        return
    rng = random.Random(num("DEMO_RANDOM_SEED", 42))
    n = num("DEMO_BOOKING_COUNT", 1000)
    total = num("DEMO_WEEKLY_AD_SPOTS", 24860)
    nd = num("DEMO_DEVICE_COUNT", 10000)
    c.execute(
        datasets.insert().values(
            id="demo",
            workspace="demo",
            name="Synthetic data",
            created=now(),
            end_day="2026-12-07",
            digest="fixture-1",
        )
    )
    ads = []
    books = []

    def ad(dt, b, ch, creative, dur, booking="", campaign="Organic"):
        i = len(ads)
        ads.append(
            dict(
                scope="demo",
                id=f"S-{i + 1}",
                booking=booking,
                campaign=campaign,
                brand=b,
                channel=ch,
                creative=creative,
                start=dt.isoformat(),
                duration=dur,
                source="playout.csv",
                row_num=i + 2,
                market=["Hindi", "Tamil", "Marathi", "Kannada"][channels.index(ch) % 4],
                genre=["News", "Sport", "Drama"][i % 3],
            )
        )

    start = datetime(2026, 12, 1)
    faults = (
        ["duration", "missing", "timing", "duplicate", "missing"]
        + ["missing"] * 16
        + ["duration"] * 11
        + ["timing"] * 20
        + ["duplicate"] * 6
    )
    for i in range(n):
        k = f"B-{1024 + i}"
        b = brands[i % 32]
        ch = channels[i % 3 if i < 5 else i % 23]
        dt = start + timedelta(
            days=(6 - i % 7),
            hours=20 if i == 0 else 9 + i % 9,
            minutes=30 if i == 0 else i % 60,
        )
        fault = faults[i] if i < len(faults) else ""
        cr = "NT-07" if i == 0 else f"C{i % 50}"
        campaign = f"Media {i % 6 + 1}"
        books.append(
            dict(
                scope="demo",
                id=k,
                brand=b,
                channel=ch,
                creative=cr,
                campaign=campaign,
                start=dt.isoformat(),
                duration=30,
                source="bookings.csv",
                row_num=i + 2,
            )
        )
        if fault != "missing":
            for _ in range(1 + (fault == "duplicate")):
                ad(
                    dt + timedelta(minutes=3 if fault == "timing" else 0),
                    b,
                    ch,
                    cr,
                    20 if fault == "duration" else 30,
                    k,
                    campaign,
                )
    for week, goal, ranks in [
        (0, total, [1240, 980, 840, 720, 610]),
        (-1, 21300, [1051, 830, 735, 609, 536]),
        (-2, 18000, []),
        (-3, 17700, []),
        (-4, 17300, []),
    ]:
        size = 0 if week == 0 else len(ads)
        base = start + timedelta(weeks=week)
        for j, count in enumerate(ranks):
            for i in range(count - int(j == 0 and not week)):
                ad(
                    base
                    + timedelta(
                        days=rng.randrange(7), minutes=rng.randrange(1140, 1380)
                    ),
                    brands[j],
                    rng.choice(channels),
                    "P" + str(j),
                    30,
                )
        while len(ads) - size < goal:
            m = rng.randrange(1440)
            day = rng.choices(range(7), weights=[93, 84, 97, 100, 112, 103, 121])[0]
            ad(
                base + timedelta(days=day, minutes=m),
                rng.choice(brands[5:] if 1140 <= m < 1380 else brands),
                rng.choice(channels),
                "A" + str(m),
                15,
            )
    bulk(c, book, books)
    bulk(c, spot, ads)
    devices = [
        dict(
            scope="demo",
            id=f"D-{i:05}",
            delay=900 if i < 18 else 150 if i < 138 else 30,
            interval=60,
            duplicates=int(138 <= i < 198),
            rate=800 if 198 <= i < 258 else 40,
        )
        for i in range(nd)
    ]
    bulk(c, device, devices)
    series = []
    truth = []
    for day in range(35):
        d = (start + timedelta(days=6 - day)).date()
        for m in range(1440):
            minute = f"{d}T{m // 60:02}:{m % 60:02}:00"
            value = 3500 + (
                [0, -100, 100, 200, -200, 100, -100][(day - 1) % 7]
                if day
                else rng.randint(-160, 160)
            )
            if not day:
                if m == 1215:
                    value = 8420
                truth.append(
                    dict(scope="demo", id=minute, incident=int(m in (1215, 1188, 1082)))
                )
                if m == 1188:
                    continue
            series.append(
                dict(
                    scope="demo",
                    id=minute,
                    market="Market 04",
                    minute=minute,
                    count=value,
                    duplicates=int(not day and m == 1082),
                    batch=f"feed-{day}-{m}",
                )
            )
    bulk(c, bucket, series)
    bulk(c, labels, truth)
    c.execute(
        datasets.update()
        .where(datasets.c.id == "demo")
        .values(
            counts=dict(
                bookings=n, playouts=len(ads), telemetry=len(series), devices=nd
            )
        )
    )
    seed_cases(c, books)


def seed_cases(c, books):
    faults = ["duration", "missing", "timing", "duplicate", "missing"] + [
        "missing"
    ] * 16
    for i, r in enumerate(books[1:19]):
        c.execute(
            cases.insert().values(
                scope="demo",
                id=f"INV-{10487 - i}",
                ref=r["id"],
                issue={
                    "missing": "Missing log",
                    "timing": "Timing deviation",
                    "duplicate": "Duplicate candidates",
                }[faults[i + 1]],
                source=r["channel"],
                severity=["High", "Medium", "Low"][i % 3],
                status="Open",
                owner="Analyst",
                timeline=[],
                created=now() - i * 3600,
                evidence=r,
            )
        )
