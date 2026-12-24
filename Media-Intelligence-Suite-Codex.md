# Codex build brief — AI Media Intelligence Copilot

Act as the lead engineer, product designer and QA engineer. Implement a working standalone centralised multi-agent application from scratch in this workspace. The first audience is a BARC India discovery meeting. Deliver the application, source, migrations, local startup scripts, tests and demo instructions. Start by inspecting the workspace, applicable repository instructions, available runtimes and the four reference images. Write a short implementation checklist, then execute it through verification without waiting for approval of routine engineering decisions. Update BUILD_STATUS.md as you finish each milestone so another session can resume. Never claim a feature works without testing it. Do not stop at a plan, scaffold or static prototype.

## 1. Product boundary and success story

This is a greenfield product. Use its own codebase, local database, credentials, branding, data model, environment, ports and deployment configuration. Do not import, connect to, fork or modify any existing product or account. If this folder contains an unrelated application, create an isolated media-intelligence-suite subdirectory. Preserve user files and the design references. Work locally. Do not publish, provision cloud resources, contact anyone or send data externally by default.

Build one web application with one authenticated workspace, one shared dataset catalogue, one run history and one investigation system. The three working proofs of concept are AI Copilot for media intelligence, SpotReview for booking reconciliation and SignalGuard for data quality. A user must be able to initiate the same complete workflow from the dashboard, the Copilot or a scheduled job and navigate from a report number to the evidence behind it.

BARC India is a prospective audience. This is an independent concept. Never use BARC logos, claim endorsement, imply access to YUMI, SpotTrek, private data or actual subscriber feeds, or issue official audience ratings or advertising certificates. Always display Synthetic data for seeded and simulated inputs, including exports. Keep user-uploaded data in a separate workspace outside the seeded demo. Use fictional brands, channels, device identifiers and markets. Distinguish observed ad logs from booked ads, device events, audience reach and ratings. Never infer reach, ROI or audience size from spot counts or device traffic.

## 2. Build and run architecture

Use the following defaults unless a concrete compatibility issue requires an equivalent implementation. Pin compatible versions, commit lockfiles when producing the project files and document substitutions. Keep the local stack small.

- apps/web — Next.js App Router, strict TypeScript, Tailwind CSS, accessible shadcn/ui primitives, Lucide icons, Apache ECharts, TanStack Query, typed client generated from OpenAPI. Serve through same-origin /api proxy. Bundle fonts and assets locally.
- apps/api — Python 3.12, FastAPI, Pydantic, SQLAlchemy 2, Alembic. PostgreSQL as the shared source of truth. Use SQL aggregates, pandas where useful, scikit-learn for anomaly scoring. Keep all formulas in tested service functions shared across pages and exports.
- apps/worker — reuse the Python service package. Use LangGraph for explicit state, routing, fan-out, fan-in and checkpointing. Use a separate durable worker with a PostgreSQL job queue, leases, heartbeat, retries and recovery. A single scheduler process or lock-protected scheduler loop enqueues due jobs exactly once per schedule occurrence. No Redis dependency required.
- providers — implement a typed AI adapter with an offline deterministic intent parser and response templates, a real local Ollama adapter and a server-only Groq adapter, both required in code and optional at runtime. Test adapters with fixtures. No keys required for default use. Clearly identify active mode as Guided offline, Local AI or Cloud AI. Never label a template response as model-generated. No hosted requests without explicit configuration and opt-in. No raw uploaded files, device rows or secrets in prompts.
- infra — Docker Compose with web, API, worker and Postgres, named volumes, health checks, migrations and idempotent seed. Bind exposed ports to localhost by default. Supply .env.example, .gitignore, scripts/start-demo.ps1, scripts/start-demo.sh, scripts/test and safe reset scripts. Support Windows PowerShell via Docker Desktop and macOS/Linux. After initial installation and image build, operate without internet, CDN assets or paid services. Include a network-off rehearsal and instructions to preload images before a meeting.
- Keep app components reusable. Separate agents, tools, repositories, API routes, UI, seed generators, fixtures, tests, design references, docs and export templates. Keep local demo and production settings distinct. No external service is required to sign in to demo mode.

## 2A. First priority — make the three user journeys work

This is a functional product build. Start with a complete local journey through real data, computation, review and a downloadable report. Keep the four original screen designs in section 3. Place extra controls inside existing drawers, detail panels and Settings. Finish all eight agents and the remaining pages, but never require people to visit Agent Centre, choose a model, configure an API, upload data or understand agents to use the seeded demo.

### Default experience

1. Open directly to the populated Dashboard in isolated local demo mode. Keep the demo label visible. The seeded sample is already loaded. No setup wizard. When someone wants their own data, offer “Upload files” and a template through Data sources. Show which version, period and market are active throughout. Never silently mix uploaded and sample records. For a non-sample dataset replace the sample label with the dataset name and appropriate status.
2. “Run complete analysis” starts one read-only analysis of the selected snapshot with a draft report. A single click is sufficient. Disable duplicate starts, preserve the run across refresh and give a link to reopen it. Show plain-language progress such as “Checking bookings” and “Preparing your report” backed by actual events. Technical agent names, logs and timings stay in “Show details”.
3. On completion, show three short findings with clickable evidence and a primary next action, e.g. “58 bookings need review” → “Review bookings”. Keep the same run, filters and return path. Show completion time and stale data warnings. A rerun on changed inputs produces a new snapshot. Do not change the prior report.
4. When records are missing, explain exactly what is missing and offer one recovery action. Example — “Upload a booking sheet to compare it with these broadcast logs.” Never turn missing inputs into zeroes. Keep available modules usable. Failed provider calls must never discard a successful calculation.
5. Ordinary users see a concise finding, its evidence and what to do next. Keep raw SQL, model details, thresholds and audit events available on demand. Use plain English, IST, readable dates, consistent units and keyboard-accessible controls. A back action restores list selection, scroll, filters and draft notes. No technical errors or secret values in notifications.

### Journeys to build and verify before visual polish

| User goal | Essential actions | Observable outcome |
| --- | --- | --- |
| Understand ad activity | Ask Copilot or choose a suggested question. Select “Break down by day” and inspect the source. | Computed answer, chart, retained time scope and source rows. Switching period updates the answer and chart. |
| Check a booking | Open SpotReview → B-1024 → View log → Mark reviewed. | Compare 30s with 20s. Add a note or open a case. After refresh the decision is visible and the original discrepancy still exists. |
| Investigate unusual activity | SignalGuard → select spike → Open investigation. | Show observed versus expected and recommended checks. A second click opens the existing case. Simulate a gap, inspect the new alert, remove the simulation and verify baseline recovery. |
| Share findings internally | Run complete analysis → View draft → Request review → approve as Reviewer → Download. | One traceable, labelled report using all successful branch results. Only an approved version can be downloaded as final. No external delivery. |

If a user asks Copilot for a consequential action, show a specific confirmation with affected records, permissions and an option to cancel. Navigation and ordinary analysis need no extra modal. A provider change or retry must never replay a write. Keep queue review, case resolution and report approval separate.

## 2B. Zero mandatory external API spend

Everything must start and pass the core tests with zero external keys. Keep the standard installation local using PostgreSQL, LangGraph, FastAPI, the web app and worker. Do not require LangSmith, a hosted vector database, a cloud account, external telemetry, paid fonts, search APIs, SMTP, BARC feeds or remote storage. Disable external tracing and analytics by default. Use NumPy, pandas, SQL and Python for computations, RapidFuzz for optional candidate ranking, SciPy where needed for statistical tests, scikit-learn for ML, Faker for seeded names, ECharts and local file generation. A fuzzy name score alone never verifies an airing. Use joblib only for trusted locally generated model artifacts. No remote model downloads at app startup.

Include all three runtime modes in one build. LangGraph owns execution in every mode. Every operational page, scheduled task, matching rule, statistical calculation, alert, review action, approval and report format must work even with no model server. Use the term “Guided offline” for the bounded parser. It supports the nine questions in section 5, sensible paraphrases, contextual filters and structured suggestions. It cannot answer arbitrary language. Offer clickable supported questions and filter controls when intent is unclear.

### One shared provider manager

Implement one server-side manager used by both API and workers. No agent or browser calls a model endpoint directly. Keep adapter registration, health checks, capabilities, provider selection, structured intent parsing, optional explanation generation, cache, quotas, cancellation and error mapping here. Use typed objects for requests and results including actual mode used, model if any, usage where available, latency, source references, fallback reason and validated payload. Separate the user's selected preference from the mode that served the response.

| Preference | Allowed order | When to use |
| --- | --- | --- |
| Local AI, default | Installed local Ollama model → Guided offline | Start here with no key. If the model is absent, continue straight to guided answers. |
| Cloud AI, explicit opt-in | Groq → local Ollama → Guided offline | Only when deployment policy, admin opt-in, permitted synthetic scope and budget all allow it. |
| Guided offline, forced | Deterministic tools and templates only | No model probes, calls, model cache reuse or downloads. Local application services still work. |

A local failure never escalates to the cloud. A blank key or disabled cloud setting skips Groq without an outbound request. Only permit cloud prompts from the seeded synthetic workspace with eligible aggregate data. For uploaded data route locally even when Cloud AI is preferred. Validate policy at execution time for each job and before every retry, including after restart. Never pass raw uploaded rows, device identifiers, private questions, user identities, tokens, notes or connection strings to hosted services. Use allowlisted structured fields, redacted metric requests and minimal aggregate facts. Reject or locally process unsafe free text. Enforce authentication and scope before using caches. Keep provider messages out of audit logs.

### Provider implementations

- Ollama — use the official local HTTP API, GET /api/tags for installed models, POST /api/chat with stream disabled and structured JSON where supported. Default qwen3:4b. Show installed local choices. Accept locally installed compatible alternatives after an explicit choice. Do not route to cloud-backed models. Provide native localhost, Windows Docker Desktop host gateway and optional private Compose service instructions. No cloud token. Document the optional manual command “ollama pull qwen3:4b” and preflight on the actual meeting laptop. Never expose the local inference port publicly.
- Groq — use the official server SDK or its authenticated API. List active models on explicit permitted connection test. Configure openai/gpt-oss-20b for normal tasks and openai/gpt-oss-120b only for separately enabled complex summaries. Check current model access before selection. Do not assume a model, quota or free plan is permanent. Never enable billing, switch to an unapproved model or request paid capacity. If eligibility is uncertain, stay local. Use a dedicated free-plan account/key without paid auto-upgrade for a zero-spend meeting. Application request limits alone cannot guarantee the provider bill.
- Provide Settings → AI providers with a simple choice of Local AI, Cloud AI or Guided offline. Show available/unavailable, current serving mode, plain-language fallback reason, last successful check and a Test connection button. Hide technical details in Advanced with approved model choice, usage today, configured limits, remaining app budget, average latency, recent redacted failures, provider cooldown and cache hits. Only admins can configure providers. Show “Key configured” or “Key missing”. Never return the key to any client. Read credentials from server environment only. A secret's presence alone never activates cloud mode. Connection tests respect the same policy and use a tiny synthetic example, never a user's question. Test failures cannot prevent login or mark the app unready.
- Notifications should be subtle, e.g. “Using guided answers. Your data checks are still running.” Offer “Try again” or supported questions. Avoid repeated warnings per agent. Show the actual mode on each answer and report provenance. A local/hosted selection cannot imply the model verified a calculation.

### Resource control and resilience

- Parse deterministic requests first. For novel questions ask a model for a schema-validated plan only when necessary. Prefer one shared summary over eight calls. Full analysis should require zero model calls in guided mode and at most two successful language calls by default with a model. Never ask a model to perform arithmetic, set status, execute SQL, choose privileges or invent a cause.
- Maintain shared atomic counters and bounded request queues across workers. Reserve request and estimated token capacity before dispatch, count retries and tests, reconcile actual usage if provided and label estimates. Use configurable per-minute and daily request and token ceilings, provider limits when known and the stricter applicable limit. Show app budget separately from provider-reported availability. Caps are conservative examples, not promised quotas. Budget exhaustion immediately selects the next allowed mode. No hidden retry loops.
- Use short bounded health probes and one total interaction deadline covering queueing, retries and fallback. Skip absent providers quickly. Limit retry to one transient failure when time and budget permit, with jitter. For 429 respect Retry-After, set a shared cooldown and continue locally without blocking the user. For 401/403, missing model, timeout, invalid JSON, unsupported figures or policy violation, discard untrusted output and use the safe fallback. Never retry permanent errors. Implement a circuit breaker with recovery probe. Do not let stale responses overwrite an answer after cancellation.
- Cache only validated, safe results scoped to workspace, effective permissions, input versions, metric/rule versions, resolved query and follow-up context, locale, provider, model and prompt version. Use short TTL and invalidate on relevant changes. Never cache commands or reuse across modes or workspaces. Keep deterministic result lineage intact.
- For a hosted model that is unavailable mid-run, preserve completed branches and finish with a verified template. For a failed measurement/data branch, report missing data separately. A model outage alone must not cause an incomplete report.

### Configuration contract

Use the supplied .env.example where present. If the prompt is used alone, generate it using these defaults. Generate unique local DB and session secrets on first launch, reuse them across restarts, protect local files and ignore .env in Git. Empty secret placeholders must never become real credentials. Construct a correctly escaped database URL server-side from the DB settings. Fail closed for unsafe production settings. Document each setting and test that it affects behaviour. The optional hosted model is disabled until both the deployment and admin permit it.


```dotenv
# Server settings only. Leave blank values empty in the distributed example.
APP_ENV=development
DEMO_MODE=true
APP_TIMEZONE=Asia/Kolkata
APP_PORT=3000
API_PORT=8000
POSTGRES_HOST=postgres
POSTGRES_DB=media_intelligence
POSTGRES_USER=media_admin
POSTGRES_PASSWORD=
SESSION_SECRET=
SESSION_EXPIRE_MINUTES=120
AI_PROVIDER=ollama
CLOUD_AI_ENABLED=false
FORCE_GUIDED_OFFLINE=false
OLLAMA_ENABLED=true
OLLAMA_BASE_URL=http://host.docker.internal:11434
OLLAMA_MODEL=qwen3:4b
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b
GROQ_REASONING_MODEL=openai/gpt-oss-120b
GROQ_REASONING_ENABLED=false
# Application caps only. Lower them if the account has stricter limits.
GROQ_MAX_REQUESTS_PER_MINUTE=8
GROQ_DAILY_REQUEST_BUDGET=80
GROQ_TOKENS_PER_MINUTE=6000
GROQ_DAILY_TOKEN_BUDGET=120000
AI_HEALTH_TIMEOUT_SECONDS=2
AI_INTERACTION_DEADLINE_SECONDS=20
AI_MAX_RETRIES=1
AI_CACHE_TTL_SECONDS=300
AGENT_MAX_RETRIES=3
AGENT_TIMEOUT_SECONDS=120
AGENT_MAX_CONCURRENT_TASKS=3
DEMO_RANDOM_SEED=42
DEMO_DEVICE_COUNT=10000
DEMO_BOOKING_COUNT=1000
DEMO_WEEKLY_AD_SPOTS=24860
TIMING_TOLERANCE_MINUTES=2
DURATION_TOLERANCE_SECONDS=0
STORAGE_PROVIDER=local
REPORT_STORAGE_PATH=/app/data/reports
UPLOAD_STORAGE_PATH=/app/data/uploads
LANGSMITH_TRACING=false
NEXT_TELEMETRY_DISABLED=1
```

AI_PROVIDER accepts ollama, groq or guided. FORCE_GUIDED_OFFLINE takes precedence over all configuration and UI choices. Local application calls are permitted. Agent task retries must not multiply provider retries.

## 3. Visual contract

Open these PNGs as images before implementing. If missing, proceed from the written specifications and disclose missing references. Never display an entire reference screenshot as the UI. Rebuild it using real interactive components, selectable text, accessible tables and data-driven charts.

| File | Route | Initial state |
| --- | --- | --- |
| design/references/Dashboard.png | /dashboard | Weekly executive overview |
| design/references/AI-Copilot.png | /copilot | Saved prime-time question with computed answer |
| design/references/SpotReview.png | /spotreview | Booking B-1024 selected |
| design/references/SignalGuard.png | /signalguard | 20:15 spike selected |

Use references for hierarchy, proportions, spacing, colour, icon placement and interaction emphasis. Where mockup labels or example chart geometry conflict with actual data, use the computed data. Preserve all four primary screens. Optimise desktop at 1584 × 992 and verify at 1440 × 900 and 1366 × 768. Maintain usable tablet and mobile layouts at 1024 and 390 px. Avoid clipping, horizontal page scroll, tiny labels, generic marketing heroes and decorative filler.

Shared shell
- Full-height midnight navy sidebar about 18.5% of desktop width, constrained to 236–296 px. Mint ascending signal mark beside white two-line AI Media Intelligence Copilot wordmark. Selected row has a translucent teal background, mint icon, text and left marker. All other rows have white outline icons.
- Keep the visible order Dashboard, AI Copilot, SpotReview, SignalGuard, divider, Reports, Investigations, Data sources. Add one compact expandable Operations group below for Agent Centre, Workflows and Audit logs. Place Settings and KM / Kushagra Mishra / Admin at the bottom. Implement Media Analytics as a drill-down from Advertising activity and Copilot rather than another primary navigation item. Collapse to a drawer on narrow screens.
- White top bar, Workspace / current page breadcrumb, amber Synthetic data badge and functional notifications bell. Light ice canvas #F3F7FB, white cards, subtle borders #D7E1EB, 14–16 px corner radii, 16–24 px gaps, dark navy typography, deep teal #00877E actions, mint #2FE8CA accents, periwinkle comparison series, amber warnings, coral critical issues. Use Inter or a bundled equivalent. Match the PNG density. Make focus, hover, selected, loading, empty, success, partial, offline and error states explicit. Support keyboard navigation, sufficient contrast and non-colour severity labels. Provide chart tooltips and table alternatives.

Dashboard
- Date range 1–7 Dec 2026 and Export report on the right. Add a visible compact Run complete analysis action beside these controls without crowding. On small screens wrap actions.
- Four KPI cards with data-backed sparklines for Ad spots 24,860, Booking match rate 94.2%, Healthy devices 97.4%, Open investigations 18. Show denominators and scope on hover. Link cards to filtered source views.
- Wide two-series Advertising activity area chart this week versus previous week. Narrow Booking reconciliation doughnut with 942 matched and 58 review. Below, Recent investigations table and pale mint AI Copilot prompt card. Route typed questions into Copilot. Use fictional channel names even where mockups depict real channels.
- During a run, show a collapsible progress drawer listing actual agent states, counts, timestamps, warnings and links to results. Keep the dashboard usable while work proceeds.

AI Copilot
- Two-column page, wide conversation and narrower Analysis details and Suggested questions cards. New chat, saved sessions, user prompt bubble, assistant summary, horizontal bar chart, View query, Export chart, suggested follow-ups and bottom composer. Support cancel, retry, source inspection and keyboard submission.
- Start demo with a genuine saved conversation generated through the same query path. Ask “Which brands led prime-time advertising last week?” Show five bars ranked Nilora Tea 1,240, Veyo 980, Mira Foods 840, Arvo 720, Luma 610. Nilora Tea grew approximately 18% from 1,051. Show the actual comparison period and rounding. Right rail shows All India, 19:00–23:00 IST, 1–7 Dec 2026, Playout logs.
- Media Analytics drill-down supports brand, channel, genre, market, date, time band and previous-period comparisons. Offer CSV and PNG export, sortable tables, and links to filtered logs.

SpotReview
- Upload logs and Run reconciliation. Four KPI cards Booked 1,000, Matched 942, Needs review 58, Match rate 94.2%. Left review queue with issue, status, campaign and date filters, search, paging, selected row and multiselect assignment. Right evidence panel with booking ID, brand, channel, booked versus recorded table, highlighted differences, recommended check, View log and Mark reviewed.
- Default B-1024 Nilora Tea on Orbit Hindi. Both starts 20:30 IST, booked 30s, observed 20s, creative NT-07. Show “10 seconds shorter than booked” and request verification of approved creative. Seed B-1025 missing log, B-1026 timing, B-1027 ambiguous duplicate and B-1028 missing log. Make row selection and deep links persistent.
- Expose timing tolerance, rules version, source file and row IDs. Changing tolerance starts a new versioned calculation with a before/after difference. Never erase earlier human decisions.

SignalGuard
- Last 24 hours selector and Simulate incident. Cards Monitored devices 10,000, Healthy 9,742, Flagged 258, High priority 18. Chart of events per minute with shaded expected range, teal line, coral spike at 20:15 IST, linked alert queue and right-hand selected incident panel. Support zoom from 24h to incident context, maintaining correct axis labels.
- Show Market 04, 8,420 events/min observed versus 3,100–3,900 expected, severity, method, source events, suggested checks and Open investigation. Clarify when cards represent all devices while chart is scoped to one market. Clicking a different alert updates all relevant evidence and chart context.
- Simulate incident only in synthetic workspaces. Allow spike, transmission gap or duplicate batch. Insert a tagged synthetic batch, rerun detection, stream actual progress, highlight new result, allow removal of just that simulation and recompute. Never simulate by merely swapping frontend numbers.

## 4. Implement eight cooperating agents

Build an actual executable graph. Each agent is a bounded node with typed input, output, permitted tools, evidence references, timeout, error handling and tests. Use model reasoning only for tasks that benefit from language interpretation. Deterministic nodes own data changes, arithmetic and approvals. Do not create eight independent chatbots.

| Node | Responsibility and output |
| --- | --- |
| 1 Orchestrator | Authenticate actor, resolve workspace and dates, parse request, validate permissions, choose approved workflow, create immutable manifest and task dependencies. |
| 2 Ingestion | Inspect referenced datasets or staged imports, validate schema, standardise time and units, quarantine errors, publish versioned inputs and a quality summary. Reuse valid snapshots. |
| 3 Media Analytics | Execute approved metric queries, calculate trends, ranks and comparisons, return typed result tables, scope and evidence IDs. |
| 4 SpotReview | Run one-to-one candidate matching and reconciliation, persist field differences, reason codes and candidate evidence. |
| 5 SignalGuard | Compute device health, statistical baselines, ML scores and anomaly explanations with timestamps and model version. |
| 6 Investigation | Link related findings using explicit time, feed and market evidence, deduplicate, prioritise review items and propose next checks. Preserve uncertainty. |
| 7 Validation | Independently recompute totals, test scope, units, completeness and citations, reject unsupported claims and flag missing inputs. Return pass, partial or blocked with reasons. |
| 8 Reporting | Produce validated narrative, charts and export files, link to investigations and request approval where required. |

Graph behaviour
- Full analysis follows Orchestrator → Ingestion → parallel Analytics, SpotReview and SignalGuard → join → Investigation → Validation → Reporting → review where required → completed. Allow a stalled branch to time out and explicitly mark its section unavailable. A failed validation blocks a final report. A partial report carries a conspicuous incomplete label.
- A simple analytical question routes only through relevant nodes. A reconciliation run should not require telemetry. A device investigation should not require ad bookings. Missing inputs produce actionable instructions and a list of skipped steps.
- Persist run_id, workspace_id, actor, trigger, request, resolved filters, dataset versions, rules/model versions, parent task IDs, status, evidence IDs, timestamps, attempts, progress, warnings, errors and artifact IDs. Store structured references rather than entire datasets in graph state. Keep branch outputs independent and merge by stable keys.
- State transitions include queued, running, waiting_for_review, completed, partial, failed and cancelled. Implement cooperative cancellation, bounded retry with backoff for transient errors, idempotency keys, recovery after worker restart and authenticated human resume. Never duplicate cases or publish twice after retry. Stream events through SSE with event IDs, reconnect and polling fallback. Persist before broadcasting. Show concise actions and evidence, never private model reasoning.
- Agent Centre shows a live dependency view and table, current and previous runs, timing, counts, inputs, outputs, error summaries, retry failed node, cancel and resume controls according to role. Do not fake progress or introduce artificial delays. Preserve a completed run timeline for meeting playback.

## 5. Data, fixtures and business rules

Implement relational migrations and indexes. All tenant data must be scoped by workspace. Model users, memberships, roles, datasets, versions, imports, rejected rows, channels, brands, campaigns, creatives, bookings, playout logs, device summaries, telemetry buckets, baselines, matches, alerts, investigations, investigation links, comments, approvals, conversations, messages, query results, workflows, schedules, runs, tasks, events, reports, artifacts and audit history. Use foreign keys, uniqueness constraints and sensible time/ID indexes. Store UTC timestamps and display Asia/Kolkata. Validate incoming timezone assumptions. Preserve raw source identity, row number, file digest and transformations. No personal household records.

Default seed
- Reproducible random seed 42, stable IDs, versioned generator and fixtures. Pin demo clock to 8 Dec 2026 00:00 IST with a visible demo date. For the reference conversation define “last week” explicitly as the last seven complete days, 1–7 Dec. Use 24–30 Nov for prior comparison. Display the resolved interval before answering. Outside demo mode use the actual clock and make calendar-week versus rolling-seven-day wording explicit.
- Generate at least 28 days of history before the demo week for baselines, with multiple Indian language markets, 20+ fictional channels and 30+ brands. Construct constrained fixtures first, fill remaining records, then verify totals with real database queries. No hard-coded aggregate response payloads, conditional answers based on question strings or screenshot-specific frontend constants.
- Exactly 24,860 current-week spot records across all campaigns. Prime time is [19:00,23:00) IST. Ensure other brands stay below the fifth brand in the selected ranking. Generate prior comparison rows too. Booking reconciliation covers a distinct imported 1,000-booking sample linked to a subset of those logs. Other advertising logs must never inflate that denominator.
- Seed 942 matched bookings, 18 missing records, 12 duration mismatches, 21 outside the start window and 7 ambiguous duplicate candidate sets. Include a three-minute offset example so moving tolerance from ±2 to ±5 minutes changes results. Seed 18 open investigations with stable links. A flagged record can remain in a queue without becoming a case. Do not equate exceptions, distinct devices, high-priority devices and open cases. Seed reruns must not inflate any totals.
- Generate 10,000 virtual devices, compact per-device health snapshots and market-level one-minute aggregate series. Keep the default laptop workload manageable. Store event_count per bucket rather than millions of event rows. Generate known labelled anomalies in a separate evaluation table. Engineer a reproducible baseline for the selected market and minute using historical values, e.g. median 3,500 and median absolute deviation 100 with a ±4 MAD band. Data must yield the chart and alert through the detector. Include 258 distinct flagged devices of which 18 are high priority. Derive counts from device-level rules, separately from market-level spikes.
- Provide demo CSV/XLSX templates for bookings and playouts, telemetry CSV, a clean sample, malformed rows and a smaller live-upload scenario. Allow mapping headers, previewing rows, reviewing errors, confirming import, and choosing a separate dataset version. Deduplicate repeated imports by content and scope. Do not overwrite demo fixtures or partially publish invalid data.

Minimum fields
- Bookings: booking_id, campaign_id, brand_id, channel_id, creative_id, scheduled_start, duration_seconds, optional agreed_window.
- Playouts: spot_id, optional booking_id, campaign_id, brand_id, channel_id, creative_id, actual_start, duration_seconds, source_id.
- Telemetry: bucket_start, market_id, event_count, optional device_id for device records, last_seen, expected_interval, duplicate_count and batch_id as appropriate. Document separate schemas for market buckets and device health.

Reconciliation engine
- Normalise channel aliases, reference IDs, dates and units. Use a reliable shared booking reference first, then validate all fields even for direct joins. Otherwise use a bounded search around scheduled time within campaign or brand, keeping channel and creative differences visible. Keep candidate search horizon separate from acceptance tolerance. Handle dates across midnight.
- Assign a playout to at most one booking. Treat ties and competing claims as ambiguous. Preserve unmatched extra logs separately. Store exact match, missing record, duration, timing, channel, creative and ambiguous reason codes. Count one primary disposition per booking and retain secondary deviations. Document deterministic precedence. Missing log means evidence unavailable, never proof that an ad did not air.
- Match rate = distinct within-rule bookings / eligible bookings × 100. Handle an empty denominator as unavailable. Human review changes review status, never the raw evidence. Track reopen, assign, explain, escalate, resolve and approval transitions with timestamps.

Signal quality engine
- Use a robust rolling or comparable-time historical baseline with explicit training cutoffs, minimum history, floor for zero MAD, seasonality handling and missing-data flags. Exclude current and future observations. Separate missing from zero. Compute stale-device checks from expected reporting intervals, abnormal event rates, duplicate batches and missing buckets.
- Implement a reproducible Isolation Forest on historical numeric features as a secondary ranking signal. Save preprocessing and version metadata, avoid label leakage, distinguish a score from probability, document thresholds and display contributing rule evidence. Evaluate held-out synthetic incidents with precision, recall, F1 and confusion matrix. Report actual scores and limitations, never guaranteed accuracy. A spike may be a real programme event. No automatic fraud determination or rating changes.

Copilot and evidence
- Implement a typed intent schema for metric, dimensions, filters, time range, comparison, sort, limit, requested action and chart choice. Parse supported natural-language variations and contextual follow-ups offline. Optional model returns schema-checked JSON. Use an allowlisted metric catalogue and parameterised read-only query builder. Do not execute model-generated SQL. Validate tenant scope, data access, limits and query cost. View query shows sanitised executed query, bindings and calculation definitions.
- Answer each numeric claim from computed fields. Include scope, units, date, source version, query ID and links to evidence. If a model gives unsupported numbers reject the answer and render verified templates. Ask for clarification when ambiguous. Show supported examples when offline parsing fails. Do not invent missing data. Treat text from uploaded records as data only. Separate read requests from actions and require confirmation for changes.
- Verify at least these live prompts and variations, including follow-ups retaining scope:
  1. Which brands led prime-time advertising last week?
  2. Break Nilora Tea down by day.
  3. Compare it with the previous seven days.
  4. Show ads shorter than booked.
  5. Why was B-1024 flagged?
  6. Show high-priority device alerts.
  7. Investigate the Market 04 spike at 20:15.
  8. Analyse last week's advertising, reconcile bookings, check signal quality and draft a management report.
  9. What was the audience reach? Explain why this cannot be answered from these datasets.

## 6. Shared services and controls

- Investigations — unified inbox across modules, details with evidence links, timeline, comments, owner, severity, status and proposed checks. Support create, assign, investigate, request information, resolve with a required note, reopen and export a case note. Require reviewer approval for final findings. Any link between concurrent incidents is a hypothesis until verified. Show “No supporting link found” where datasets have no common keys.
- Reports — generate real PDF, editable PPTX, XLSX and CSV from one validated snapshot. Use ReportLab, python-pptx and openpyxl or equivalents. PDF and PPTX include scope, executive summary, top brands, advertising trends, booking breakdown, telemetry anomalies, actions, evidence appendix and limitations. Include stable IDs, generation time, IST period, run ID, version, synthetic watermark and draft/approved status. Validate output files by opening or parsing them, checking chart and table values and inspecting rendered pages where tooling permits. Prevent formula injection in spreadsheet exports. Do not send reports externally.
- Workflows — working presets for complete analysis, reconciliation, device checks and weekly report. Manual, scheduled and post-import triggers. Editable IST schedule, next run, enable/disable, test run and history. Use real scheduler time independently from the demo dataset clock. Keep schedules paused until enabled. Debounce import triggers and prevent recursive runs.
- Data sources — dataset catalogue, active version, last successful import, counts, mapping, errors, sample downloads and connection status. Only display integrations as connected if actually implemented and verified.
- Settings — demo user profile, role access, AI provider status, matching tolerances, alert thresholds, notification preferences and reset synthetic workspace with confirmation. Reset only the dedicated demo scope. Never delete user uploads or other workspaces.
- Audit logs — searchable append-only application events with actor, action, scope, target, previous/new status, timestamp and trace ID. No credentials or confidential payloads. Record approvals, rule changes, imports, exports and workflow actions.
- Roles — Admin manages configuration, memberships, workflows and reset. Analyst runs analyses, imports and drafts findings. Reviewer validates, approves or reopens. Viewer has read-only access to permitted results. Enforce server-side on every action, download and event stream. Provide a local-only demo identity selector with clear role labels and default Admin. For non-demo sessions implement secure server-side authentication, password hashing, expiring sessions, secure cookies, CSRF protection, scoped access and logout. Disable demo shortcuts outside local mode. Never hardcode production credentials.
- Restrict uploads by size, row count, extension and parsed content. Reject macros, traversal filenames, unsupported archives and unsafe spreadsheet content. Validate inputs, redact logs and serve only authorised artifacts. Supply negative tests for cross-workspace access, prompt injection in uploaded text, invalid files, unsupported metrics, unapproved publication and blocked actions.
- Expose documented typed API routes for session, dashboard filters, datasets and imports, conversations, analytics, runs and event streams, reconciliations, signal alerts, simulation, cases, approvals, reports, downloads, schedules, audit, readiness and health. Return structured errors with trace IDs. UI controls must handle loading, timeouts, empty results and retries. No dead buttons or silent placeholder successes.

## 7. Implementation sequence

1. Inspect inputs. Create project structure, design tokens, navigation, database, migrations and repeatable local startup.
2. Build the seed generator, metrics catalogue, provenance and tests for all expected numbers.
3. Implement matching and signal engines with CLI or API fixtures. Wire the four primary screens to real endpoints early.
4. Implement durable orchestration and central run monitoring. Connect Copilot, context, query inspection, execution and fallback. Build investigation links, validation and review checkpoints.
5. Complete report generation, workflow schedules, data import, permissions, settings and audit. Finish and verify the real AI providers with explicit offline fallback.
6. Run the complete test suite, compare browser screenshots against all four references, correct visual drift, rehearse the demo and document limitations. If a dependency fails, diagnose and try supported alternatives. Do not substitute simulated test success.

## 8. Acceptance tests and handover

Automate tests with pytest, frontend unit tests and Playwright. Run type checks, lint, migrations, production build and browser smoke tests. Include exact reproducible commands. Verify at minimum:

- Clean checkout starts with one documented command after prerequisites. A second start does not duplicate seed data. No keys or network required after installation. Demo reset reproduces baseline counts and selected records.
- KPIs, charts, drill-downs, query results and all export formats agree for the same scope. Changing dates, filters, uploaded rows or timing tolerance changes the underlying results. Reset restores them. No fabricated data when inputs are absent.
- Test exact tolerance boundary, missing references, conflicting duplicates, reused spots, wrong feed, wrong creative, duration mismatch, midnight, invalid dates, missing telemetry, zero baseline, anomaly injection and recovery.
- Run complete analysis from dashboard and Copilot. Verify real parallel branch events, durable results, evidence links, report draft, reviewer approval, report download and audit log. Test cancellation, retry, worker restart, one unavailable branch, validation failure, manual approval resume and no duplicate schedules or cases.
- Test second isolated workspace and least-privilege roles. Confirm uploads cannot override instructions or access another workspace. No credentials in client bundles.
- Capture actual screenshots of the four seeded pages in docs/screenshots. Inspect against the references side by side at desktop size and check responsive layouts, menus, modals, downloads, navigation and keyboard focus. Fix overlaps, clipped numbers and unreadable charts. Report visual differences honestly.
- Measure actual startup, run and export times on the test machine. Document results and untested paths. Never invent performance numbers, model accuracy, integrations or test outcomes.

### Provider and usability release tests

Run automated tests using controlled fake HTTP responses and a network-denied test profile. Keep live smoke checks separate. Do not require or spend a real key for CI. Document untested providers if credentials or a model are missing. Supply a small preflight script that checks the local services, DB, migrations, seed, writable export path, worker and inferred mode. Print “Ready in guided mode” when only the model is unavailable. Never print secrets.

| Test | Expected behaviour |
| --- | --- |
| Clean startup with no Groq key and no Ollama daemon | Dashboard and all three journeys work. No setup wall or hosted calls. |
| Forced guided mode with a valid key and running Ollama | No provider traffic, including probes. All nine prompts work within the supported grammar. An unsupported prompt offers useful alternatives. |
| Local model installed, missing, slow or malformed | Correct mode label and bounded fallback. No automatic cloud call. |
| Opted-in synthetic demo with valid Groq response | Validated query/summary with traceable facts, usage, mode and successful provider audit event. |
| Hosted rate limit, timeout, revoked key, removed model, 5xx or invalid totals | Enforce cooldown or skip. Fall back locally then guided without duplicate tasks, cases or reports. |
| Uploaded data, unauthorised user, opt-in revoked mid-run or stale cache | No disallowed network calls or cross-scope answers. Rerun through permitted tools. |
| Concurrent calls, retry, cache hit, queue saturation and reset boundary | Verify shared request/token limits, actual outbound count and remaining configured budget under load. |
| Same snapshot in each mode | KPI totals, match IDs, alert facts and evidence links agree. Narrative wording may differ. |
| Laptop offline after initial build | Reboot stack, sign in, run analysis, ask a supported follow-up, review a booking, simulate an incident and open the exported PDF, PPTX and XLSX. |
| First-time user rehearsal | Complete the four journeys without visiting technical settings. Verify refresh recovery, filter continuity, keyboard actions, one-click drill-downs and useful empty states. |

Include a short docs/USER_GUIDE.md organised by tasks, with screenshots of actual tested pages and recovery instructions. Provide docs/AI_SETUP.md with separate sections for no keys, optional local Ollama and optional free-plan Groq, usage limits, privacy controls, computer restart and disabling cloud access. Verify adapter contracts against official references during implementation. Use https://docs.ollama.com/api/tags, https://docs.ollama.com/api/chat, https://console.groq.com/docs/models and https://console.groq.com/docs/rate-limits. Keep required runtime assets local.

Create README.md with Windows PowerShell and macOS/Linux instructions, .env.example, docs/ARCHITECTURE.md with Mermaid data flow and agent graph, docs/DATA_DICTIONARY.md, docs/DEMO.md, docs/TEST_RESULTS.md and BUILD_STATUS.md. Include sample imports, fixture regeneration, troubleshooting, role matrix, backups, local-only defaults and production gaps.

The five-minute meeting rehearsal should follow this order:
1. Open Dashboard and explain the synthetic dataset and scope.
2. Ask Copilot for prime-time leaders and drill into Nilora Tea. Show View query.
3. Run complete analysis and inspect the graph. Use the completed history if the run is quick.
4. Open B-1024, compare 30 seconds with 20 seconds and record a review note.
5. Inspect the 20:15 market spike, show expected versus observed and open an investigation. Demonstrate incident simulation separately from the baseline report.
6. Open the validated draft, switch to reviewer, approve and download a report. Show audit history. Reset the demo after rehearsal.

End your implementation response with the exact startup command, local URL, demo access instructions, implemented features, test commands and results, screenshot paths, known limitations and remaining blockers. Clearly distinguish a locally verified demo from a production deployment. Begin building now.
