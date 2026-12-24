from apps.api.seed import *
from apps.api.metrics import *

t = now()
with engine.begin() as c:
    seed(c)
print("seed", now() - t)
with engine.connect() as c:
    a = analytics(c, "demo", "2026-12-07")
    p = analytics(c, "demo", "2026-12-07", {"prime": True})
    print(
        a["total"], list(p["brands"].items())[:5], p["previous"]["brands"]["Nilora Tea"]
    )
    print(match("demo", "2026-12-07", config(c, "demo"))["counts"])
    g = signals("demo", "2026-12-07", 4)
    print(g["devices"], g["healthy"], g["alerts"], g["evaluation"])
