# Migration checklist

- [x] Inventory the 96 tracked paths and preserve existing changes in db.py and workspace.tsx.
- [x] Build the Next service without credentials. Keep the local .suite-build and Docker api:8000 routes.
- [x] Add Supabase SSR, authenticated API access and a pending setup screen.
- [x] Expose FastAPI from the repo root in the same Vercel project. Split runtime and developer dependencies and measure wheels.
- [x] Replace local PostgreSQL and embedded bootstrap with pooled SQLAlchemy and separate Alembic access.
- [x] Limit Data API grants, enforce membership and provision a synthetic workspace explicitly.
- [x] Store cloud uploads and exports privately. Keep in-memory rendering and local templates.
- [x] Keep LangGraph and local worker. Dispatch bounded checkpoints via authenticated Cron.
- [x] Disable local Ollama in cloud. Verify guided mode, quotas and synthetic-only Groq.
- [x] Run regression and deployment checks. Record live checks separately.

Local-only paths include compose.yaml, Dockerfiles, scripts/postgres.py, start-demo scripts,
the Windows embedded PostgreSQL package, apps/worker/main.py and template generation.
Reports currently render in memory. The existing database holds report payloads and parsed imports.
The API lifespan seeds the demo locally. No cloud process should run these startup scripts.
