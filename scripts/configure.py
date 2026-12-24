import secrets, sys, os
from pathlib import Path

if not Path(".env").exists():
    text = Path(".env.example").read_text()
    for k in ["POSTGRES_PASSWORD", "SESSION_SECRET"]:
        text = text.replace(k + "=", k + "=" + secrets.token_hex(32))
    if "--native" in sys.argv:
        text = (
            text.replace(
                "POSTGRES_HOST=postgres", "POSTGRES_HOST=127.0.0.1\nPOSTGRES_PORT=55439"
            )
            .replace("host.docker.internal", "127.0.0.1")
            .replace("/app/data", "data")
        )
    with os.fdopen(
        os.open(".env", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w"
    ) as f:
        f.write(text)
