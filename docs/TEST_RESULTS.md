# Verification record

## Local Windows run

Test host used Python 3.10.11, Node 26, PostgreSQL from the Windows npm package, and headless Microsoft Edge. Windows PowerShell commands are in README.md. No model credentials were used.

| Check | Observed result |
| --- | --- |
| Native Alembic migration and first PostgreSQL fixture insert | Passed. Fixture generation and insert took 16.78 s |
| Native restart to ready with dependencies and web assets installed | 13.24 s in the measured restart |
| Second seed against existing database | 0.109 s. Counts unchanged |
| Production Next.js build and strict TypeScript | Passed |
| Python tests using a temporary SQLite database | 15 passed. One FastAPI OpenTelemetry deprecation warning |
| Frontend formatting and date tests | 3 passed |
| Ruff syntax and selected correctness checks | Passed for apps/api and apps/worker |
| Complete analysis in the isolated pytest process | 3.52 s in one measured run |
| Approved CSV, PDF, PPTX and XLSX generation | 0.016 s, 0.797 s, 0.312 s and 0.047 s in that run |
| Browser rehearsal | Passed. 20 captures with no horizontal page overflow |

The browser used the production web build, loopback test API and disposable SQLite database with forced guided mode. The automation blocked off-site browser requests. It exercised seeded navigation, chart follow-up, query view, analysis, approval request, booking review and refresh, opening a case, gap simulation and removal, switching to Reviewer, approved PDF download, audit history and paired CSV/XLSX uploads. The native PostgreSQL stack was exercised separately for real seed calculations, API, worker, a complete run and the request-review step. The first browser test matched a hidden timeline label. Its selector was corrected. A later runner left a Windows virtual environment launcher holding the test file during cleanup. The runner now invokes the underlying Python executable directly on Windows.

On the backend the tests cover nine guided questions and an unsupported question, branch validation, missing inputs, cancellation, lease recovery, schedule deduplication, case deduplication, cross-scope access, CSRF rejection, upload errors, timing boundary and midnight, competing claims, multiple simulation types, tolerance changes, role checks and all four file types. PPTX and XLSX were reopened by library. CSV contents and PDF signatures were checked. PDF and presentation layout have not been inspected in independent desktop viewers.

## Data checks

The complete week contains 24,860 spots. Prime-time results are 1,240, 980, 840, 720 and 610. Nilora Tea has 1,051 in the previous period. Of 1,000 bookings, 942 match, 18 have no log, 12 have duration mismatches, 21 are late and 7 have ambiguous duplicates. Timing tolerance of five minutes leaves 37 discrepancies. The health snapshot has 10,000 devices, 9,742 healthy and 18 high priority among 258 flagged.

The 20:15 spike reaches 8,420 versus 3,100–3,900 expected. On 1,440 held-out synthetic minutes with three labelled incidents, the rule detector returned TN 1,437, FP 0, FN 0, TP 3. Precision, recall and F1 were all 1.0 on this constructed example. Isolation Forest alone at 0.5 returned TN 308, FP 1,129, FN 1, TP 2. Precision was 0.00177, recall 0.667 and F1 0.00353. The normal training distribution is deliberately narrow and discrete. Do not treat the secondary score as an operational classifier. Validate on representative historical data before any real use.

## Visual comparison

The original four PNGs are preserved in design/references. Rendered screens are under docs/screenshots with the same base names and width suffixes for 1440, 1366, 1024 and 390. Desktop captures use 1584 × 992 viewports with full-page output. The sidebar, cards, selected evidence and primary actions follow the supplied layouts. Differences include additional workflow controls, the Operations group, scope and provenance labels, data-driven sparklines and the true 24-hour timeline. Small layouts use a drawer, stack evidence below lists and scroll wide tables within their cards. The captures are visual comparisons, not a pixel-difference certification.

## Remaining gaps

- Docker, macOS/Linux, a clean dependency install on a second laptop, a physical network-off reboot, live Ollama, live Groq and non-demo HTTPS authentication remain unverified. Provider tests use controlled HTTP fixtures. Browser traffic denial does not disable networking on the host.
- The architecture is a local demo. Memberships, dimensions, message histories and artifacts are partly denormalized. The system lacks a production tenant administration UI, complete retention controls, and independent security review. Demo identity switching is intentionally unrestricted on the local machine.
- The eight-node graph runs workflow presets. Simple Copilot reads use the service functions directly. State checkpoints use SQL task results. Approval is a separate persisted transition. Cancellation and elapsed step limits are cooperative. Some retries create a new analysis. Long-running resource exhaustion and abrupt multi-worker failures need additional load tests.
- Model use is bounded to local intent selection and structured report focus. Free-form narratives, autonomous consequential writes from chat, comprehensive provider concurrency testing, full provider diagnostics and account-side quota reconciliation are outside the verified behavior.
- Reports use stored findings and generate file bytes on demand. Evidence details stay in the snapshot. Links into the operational pages display the current rules and may differ after settings change. Raw file archival, row-by-row rejection history, market-specific multi-feed analysis, creative alias management and per-booking agreed windows remain limited. SignalGuard initially selects the first market. Full runs evaluate only that market.
- The UI uses custom CSS and Radix with a generated OpenAPI route catalogue. It does not use generated response types end to end. Search and summaries are bounded. Some details remain technical. Source rows in Media Analytics are limited to the first 200. Additional keyboard, accessibility and review-by-user testing is recommended.
