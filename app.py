"""ASGI entry point for the Vercel FastAPI project."""
import os

# The local launcher imports apps.api.main directly. This entry point is cloud only.
os.environ["SUITE_SERVERLESS"] = "1"
from apps.api.main import app

__all__ = ["app"]
