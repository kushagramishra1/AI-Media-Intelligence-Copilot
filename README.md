# AI Media Intelligence Copilot

Compare booked ads with recorded broadcasts, investigate unusual telemetry, and prepare reports for review. The local demo uses synthetic data and runs without an API key or a model download.

| Tool | What you can do |
| --- | --- |
| AI Copilot | Ask questions about ad activity, break down results by day, and inspect the query. |
| SpotReview | Compare bookings with recorded spots and document discrepancies. |
| SignalGuard | Investigate traffic spikes and simulate gaps in telemetry. |
| Reports | Request review, approve drafts, download reports, and inspect the audit trail. |

This independent project has no access to private BARC data and does not issue official ratings or certificates.

## Run locally

Run commands from the repository root. Choose one setup. Both use the same default ports but store their PostgreSQL data separately.

### Windows with PowerShell

Install 64-bit Python 3.10 or 3.12 with pip and Node.js 24 or 26 with npm. The first run needs internet access to install dependencies, initialize embedded PostgreSQL, and build the web app.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-demo.ps1
```

To stop the demo, run

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\stop-demo.ps1
```

After code changes, stop the demo and add `-Build` to the start command. Stop it before running `npm ci` as well, since the database binaries live in `node_modules`.

### Docker Compose

Install Python 3 and Docker Compose v2. On macOS or Linux, run

```sh
sh scripts/start-demo.sh
```

On Windows with Docker Desktop, run

```powershell
python scripts/configure.py
docker compose up --build -d --wait
```

Use `docker compose ps` to check service status and `docker compose down` to stop services while keeping the database volume.

## Try the demo

1. Open the [dashboard](http://127.0.0.1:3000/dashboard) and wait for the sample data to load.
2. Select **Run complete analysis**.
3. In **SpotReview**, open booking `B-1024` and compare the 30 seconds booked with the 20 seconds recorded.
4. In **SignalGuard**, inspect the 20:15 spike in Market 04 and open an investigation.
5. In **Reports**, request review of the draft. Use the sidebar account switcher to become **Reviewer**, then approve and download the report.

See the [five-minute walkthrough](docs/DEMO.md) or [user guide](docs/USER_GUIDE.md) for more examples.

**Keep the demo private.** Demo roles share access to uploads. Use synthetic or non-sensitive files only. Keep credentials and database files out of version control and synced folders.

## Development

The project uses Next.js for the web app, FastAPI for the API, and PostgreSQL for storage. See the [architecture guide](docs/ARCHITECTURE.md) and [data dictionary](docs/DATA_DICTIONARY.md).

Run these checks after the Windows setup. The browser test requires Edge and the web server running.

```powershell
.\.venv\Scripts\python.exe scripts/preflight.py
.\.venv\Scripts\python.exe -m pytest -qs
npm.cmd --prefix apps/web test
.\.venv\Scripts\python.exe scripts/browser.py
```

## Troubleshooting

- **Windows startup fails** — Check `data/api.err.log`, `data/worker.err.log`, `data/web.err.log`, and `data/pg.log`. Verify that ports 3000, 8000, and 55439 are available before restarting.
- **Docker service fails** — Run `docker compose logs --tail 60 api worker`.
- **Database login fails** — Restore the original `.env` paired with the database. Regenerating credentials can prevent access.
- **Reset the demo** — Use **Settings → Reset demo**. This clears demo work, including reports and reviews, but retains uploads and audit history.

## Cloud deployment

Deploy Next.js and FastAPI together using the [single-project Vercel guide](docs/VERCEL_SINGLE_PROJECT.md). Configure [Supabase](docs/SUPABASE_SETUP.md) and the [environment variables](docs/ENVIRONMENT_VARIABLES.md), then follow the [production testing checklist](docs/PRODUCTION_TESTING.md).

For AI configuration, see [local and offline setup](docs/AI_SETUP.md) or [Groq setup](docs/GROQ_SETUP.md).
