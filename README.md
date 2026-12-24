# AI Media Intelligence Copilot

For the cloud build, follow [Single-project Vercel deployment](docs/VERCEL_SINGLE_PROJECT.md) and [deployment status](DEPLOYMENT_STATUS.md). The local demo instructions below remain separate.

An independent, local discovery demo with synthetic advertising and telemetry. It has no access to private BARC data, generates no official ratings or certificates, and sends no reports externally.

## Start on Windows

Open PowerShell in the folder containing this README. Use 64-bit Python 3.10 or 3.12 with pip, Node 24 or 26 with npm, and Edge for browser tests. The first install needs internet and several minutes for packages, PostgreSQL initialization, and compilation. No model installation or API key is required.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-demo.ps1
```

Open [Dashboard](http://127.0.0.1:3000/dashboard). Allow the API to finish loading the fixtures on the first launch. The local demo signs in as Kushagra Mishra, Admin. Click the name at the bottom of the sidebar to switch roles. Use **Run complete analysis**, then request review and switch to Reviewer in Reports. The current dataset is shared by the three analysis modules.

```powershell
.\.venv\Scripts\python.exe scripts/preflight.py
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\stop-demo.ps1
```

For changed code, stop first and start with the additional flag `-Build`. Never run npm ci against a running native database because its Windows executables are in node_modules. The Windows package ships an embedded PostgreSQL build, currently a beta, exclusively for local use. The native server listens on loopback port 55439, the API on 8000 and the web application on 3000. No global database or Windows service is required.

Keep the project and especially .env and data outside synchronized folders when using sensitive data. This working copy is on a OneDrive path. Local software does not control Windows file sync. Only use synthetic or non-sensitive examples here. Demo roles can access all demo upload versions. They are for rehearsal on a trusted machine.

## Compose on macOS, Linux or Docker Desktop

From a fresh copy with Python 3 and Docker Compose v2, run `sh scripts/start-demo.sh`. On Windows with Docker Desktop run `python scripts/configure.py` followed by `docker compose up --build -d --wait`. Do not start both stacks on the same ports. Compose uses its own PostgreSQL 17 volume. It does not read the Windows database. Check `docker compose ps` and `docker compose logs --tail 60 api worker`. Stop with `docker compose down`, preserving volumes. This path was authored without Docker available on the test host.

## Testing and handover

Run in PowerShell from the project folder with the web server up. The automated rehearsal uses a separate temporary database and test API on port 8011. Running rehearse.cjs directly without TEST_API instead changes the selected demo.

```powershell
.\.venv\Scripts\python.exe -m pytest -qs
.\.venv\Scripts\python.exe -m ruff check apps/api apps/worker --select E9,F63,F7,F82
npm.cmd --prefix apps/web test
.\.venv\Scripts\python.exe scripts/browser.py
```

Run `npm.cmd --prefix apps/web run build` while the web server is stopped. From apps/web run `node node_modules/typescript/bin/tsc --noEmit` for the separate type check. The typed route catalogue in app/schema.ts is generated from openapi.json using openapi-typescript. UI data responses still use dynamic records.

- [Five-minute demo](docs/DEMO.md) and [task guide](docs/USER_GUIDE.md)
- [Optional AI and offline preflight](docs/AI_SETUP.md)
- [Architecture and operations](docs/ARCHITECTURE.md) and [data dictionary](docs/DATA_DICTIONARY.md)
- [Test results and limitations](docs/TEST_RESULTS.md) and [build checklist](BUILD_STATUS.md)

## Recovery

If the page fails, check data/api.err.log, data/worker.err.log, data/web.err.log and data/pg.log. Check ports before restarting. Confirm that .env is still paired with this database. Never replace its password by regenerating the file against an existing cluster. Stop before backing up the native data/pg folder and the protected .env separately. Restore only with matching PostgreSQL binaries. For Compose use pg_dump and pg_restore with the configured local account. Keep credentials out of reports and version control.

Reset **only the synthetic scope** with Settings → Reset demo, or run scripts/reset-demo.ps1 and type RESET. Reset clears demo reports, reviews, simulations, conversations, schedules and configuration. It restores seeded cases and retains uploads and audit history. The base rows are immutable. For a new fixture distribution, initialize a separate empty database and start against it. Use `python -m apps.api.uploads` inside the virtual environment to regenerate the sample files.

Production is disabled by default. Non-demo access requires HTTPS, a separately protected database, APP_ENV=production and DEMO_MODE=false. Use `python -m scripts.account username workspace Admin` on the server to create the initial dataset and password interactively. The command sets that actor's password and membership. Use its dataset ID at sign-in. This path needs deployment hardening and independent security review. Never expose the demo publicly.
