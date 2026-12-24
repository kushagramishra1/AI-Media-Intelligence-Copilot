from apps.api.graph import engine, tick, execute
import time, traceback

while True:
    try:
        with engine.begin() as c:
            job = tick(c)
        if job:
            execute(job)
        else:
            time.sleep(1)
    except Exception:
        traceback.print_exc()
        time.sleep(4)
