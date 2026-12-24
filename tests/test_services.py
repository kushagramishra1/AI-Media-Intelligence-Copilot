"""Verify the deployed module path in a clean process without local demo state."""

import json
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def test_services_entrypoint():
    config = json.loads((ROOT / "vercel.json").read_text())
    assert not set(config).intersection(
        {
            "experimentalServices",
            "framework",
            "functions",
            "buildCommand",
            "devCommand",
            "ignoreCommand",
            "installCommand",
            "outputDirectory",
        }
    )
    web = config["services"]["web"]
    assert web["root"] == "apps/web" and web["framework"] == "nextjs"
    assert web["bindings"] == [
        {"type": "service", "service": "app", "format": "url", "env": "APP_URL"}
    ]
    assert config["rewrites"] == [
        {"source": "/api/(.*)", "destination": {"service": "app"}},
        {"source": "/(.*)", "destination": {"service": "web"}},
    ]
    backend = config["services"]["app"]
    assert backend["framework"] == "fastapi"
    assert backend["root"] == "."
    assert backend["entrypoint"] == "apps.api.main:app"
    script = """
from fastapi.testclient import TestClient
from importlib import import_module
import sys
module, symbol = sys.argv[1].split(':')
with TestClient(getattr(import_module(module),symbol)) as client:
    assert client.get('/api/health').json()['demo'] is False
    assert client.get('/api/ready').status_code == 503
    response = client.post('/api/login',headers={'x-suite':'local'},json={'role':'Admin'})
    assert response.status_code in (403,503) and 'mis' not in response.cookies
"""
    env = {
        k: v
        for k, v in os.environ.items()
        if k.upper()
        in {"PATH", "SYSTEMROOT", "TEMP", "TMP", "HOME", "USERPROFILE", "WINDIR"}
    }
    env["PYTHON_DOTENV_DISABLED"] = "1"
    for overrides in (
        {},
        {"VERCEL": "1", "DEMO_MODE": "true", "SESSION_SECRET": "t" * 48},
    ):
        subprocess.run(
            [sys.executable, "-c", script, backend["entrypoint"]],
            cwd=ROOT / backend["root"],
            env={**env, **overrides},
            check=True,
            timeout=90,
        )
