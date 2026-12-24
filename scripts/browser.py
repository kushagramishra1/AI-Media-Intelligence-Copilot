"""Run Playwright against a disposable API database, preserving the user's demo."""

import os, sys, subprocess, tempfile, time, urllib.request
from pathlib import Path

root = Path(__file__).resolve().parents[1]
os.chdir(root)
with tempfile.TemporaryDirectory() as work:
    env = {
        **os.environ,
        "TEST_DB": "sqlite:///" + Path(work, "test.db").as_posix(),
        "TEST_API": "http://127.0.0.1:8011",
        "DEMO_MODE": "true",
        "FORCE_GUIDED_OFFLINE": "true",
        "SESSION_SECRET": os.urandom(32).hex(),
    }

    def launch(*args):
        if os.name == "nt":
            env["PYTHONPATH"] = str(Path(sys.prefix, "Lib", "site-packages"))
            return subprocess.Popen([sys._base_executable, "-m", *args], env=env)
        return subprocess.Popen([sys.executable, "-m", *args], env=env)

    assert launch("alembic", "upgrade", "head").wait() == 0
    api = launch(
        "uvicorn",
        "apps.api.main:app",
        "--host",
        "127.0.0.1",
        "--port",
        "8011",
        "--log-level",
        "error",
    )
    worker = None
    try:
        for i in range(120):
            if api.poll() != None:
                raise RuntimeError("Test API failed")
            try:
                urllib.request.urlopen(env["TEST_API"] + "/api/health", timeout=1)
                break
            except OSError:
                time.sleep(0.5)
        worker = launch("apps.worker.main")
        subprocess.run(
            ["node", "rehearse.cjs"], cwd=root / "apps" / "web", env=env, check=True
        )
    finally:
        for p in [worker, api]:
            if p:
                p.terminate()
                p.wait()
