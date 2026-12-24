# Acceptance tests

## Reproduce locally

Use a clean virtual environment with requirements-dev.txt and Node 26. Run from the repository root with no live credentials. The local application scripts still use the native database or Compose. The cloud smoke test uses an isolated API entrypoint.

```powershell
.venv/Scripts/python.exe -m pytest -q
npm.cmd --prefix apps/web ci
npm.cmd --prefix apps/web test
$env:VERCEL='1'
npm.cmd --prefix apps/web run build
node apps/web/node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.json
node scripts/smoke_services.cjs
Remove-Item Env:VERCEL
```

The smoke test requires installed Chrome, reserves loopback ports 34390/34391 and locally emulates the two rewrites. It checks 307 to /dashboard, nine frontend routes including /login and /signup, static assets, health 200, readiness 503, protected worker 403, no login attempts and responsive setup at 390 and 1440 px. It cannot verify Vercel edge routing. For local demo testing use a fresh shell, run the existing start-demo script and run scripts/browser.py as described in the local guide.

## Evidence from this migration

- The separate local .suite-build and existing Edge browser rehearsal passed against a temporary database. Dashboard, Copilot, SpotReview and SignalGuard had zero horizontal overflow at 390, 1024, 1366, 1440 and 1584 pixels. The rehearsal completed analysis, investigation, human review, approved PDF export and CSV/Excel import checks.

- Next 16.5.3 webpack, the standalone TypeScript check, three Node tests and the browser smoke test passed. The published vercel.json schema accepted both services and rewrites.
- 22 Python tests passed with one upstream telemetry deprecation warning. Tests use temporary databases and simulated external provider responses. Coverage includes deterministic analytics, matching, anomaly detection, investigations, approvals, export formats, access control, duplicate delivery, recovery, fallback and failure handling.
- A separate disposable PostgreSQL instance ran upgrades twice to 003. The test disabled TLS only on a loopback test connection and checked 26 RLS tables and denied browser grants. The synthetic import created 1,000 bookings, 99,160 playouts across periods, 50,399 telemetry rows and 10,000 devices.
- Linux x86-64 Python 3.12 wheels measured 334.02 MB uncompressed. The local archive with API sources measured about 334.14 MB uncompressed and 115.1 MB compressed. The eight requested libraries accounted for NumPy 57.79 MB, SciPy 119.93 MB, scikit-learn 33.39 MB, LangGraph 1.10 MB, ReportLab 4.87 MB, OpenPyXL 0.86 MB, python-pptx 1.29 MB and FastAPI 0.90 MB.
- An earlier CLI deployment predates this revision. Verify the Git-based deployment separately. See [deployment status](../DEPLOYMENT_STATUS.md). The local archive size is an estimate of the deployed function size.

## Cloud checks after authorization

1. Confirm the deployment log lists both services and no project-wide build override. Open the root domain and test the two health paths. Ensure no secret or localhost value is exposed. Check the final size and peak memory in Vercel.
2. Connect the existing project as documented. Readiness should turn 200 after the database is migrated and the private buckets are present. Auth and AI flags indicate configuration. The worker flag indicates recent activity and may be false when idle.
3. Verify signup, email confirmation, recovery, refresh and logout. Check a new account cannot access any workspace until provisioned. Confirm the browser cannot use the Data API to read media_suite. Validate cross-workspace denials with two synthetic accounts. Test a Viewer cannot change reviews or start analysis.
4. Provision demo members. Verify 24,860 weekly spots and the existing dashboard baseline. Test Copilot, SpotReview and SignalGuard. Start complete analysis and observe six graph stages across eight checkpoint records. Confirm expired leases recover and completed nodes do not rerun. Cancel and resume a separate test. Check one report per run and approval only by a Reviewer.
5. Use synthetic files only. Check CSV, Excel and signed staging between 4 and 5 MB, bad headers, oversize files, workspace prefixes, case notes, PDF, PowerPoint, Excel and CSV. Confirm signed downloads expire after 60 seconds and anonymous bucket listing fails.
6. Test Groq disabled, unavailable, rate-limited and opted in. Check provider usage, budget, guided fallback and that only synthetic integer aggregates leave the service.
7. Check Cron history, pg_net failures, queue depth and stale leases. Verify failed calls recover without a resident worker. Test worst-case analytics and file sizes against time, memory and transfer limits. No live Supabase, Groq or Cron result is asserted here.
