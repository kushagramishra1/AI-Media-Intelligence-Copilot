from pathlib import Path
import urllib.request, json, os, tempfile
from dotenv import load_dotenv

load_dotenv(Path(".env"))
base = "http://127.0.0.1:" + os.getenv("APP_PORT", "3000")


def get(path):
    with urllib.request.urlopen(base + path, timeout=8) as f:
        return json.load(f)


ready = get("/api/ready")
if not all(ready.values()):
    raise SystemExit("Check database, demo seed and worker.")
folder = Path(os.getenv("REPORT_STORAGE_PATH", "data/reports"))
folder.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryFile(dir=folder) as f:
    f.write(b"ok")
print("Ready in guided mode. Use Settings to test optional AI.")
