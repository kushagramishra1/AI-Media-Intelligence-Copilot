# Architecture

```mermaid
flowchart LR
 Browser --> Next[Next.js and React]
 Next -->|same origin API| API[FastAPI]
 API --> DB[(PostgreSQL)]
 DB --> Worker[Leased worker and scheduler]
 Worker --> DB
 API --> Manager[Provider manager]
 Worker --> Manager
 Manager --> Guided[Guided offline]
 Manager --> Ollama
 Manager -->|opted-in demo aggregates| Groq
 DB --> Snapshot[Report snapshot]
 Snapshot --> Formats[PDF / PPTX / CSV / XLSX]
```

```mermaid
flowchart LR
 O[Orchestrator] --> I[Ingestion]
 I --> A[Media Analytics]
 I --> B[SpotReview]
 I --> S[SignalGuard]
 A --> J[Investigation]
 B --> J
 S --> J
 J --> V[Validation]
 V --> R[Reporting]
 R --> Review{Reviewer}
 Review --> Approved
```

apps/api/graph.py compiles one LangGraph per preset. The complete and weekly graphs include all three measurement branches. The two narrow presets omit unrelated work. The scheduler uses wall time in IST and advances locked schedule rows in the enqueue transaction. The worker claims one job and uses a lease token and heartbeat. Each node checkpoints its JSON output in tasks before the next step. The event stream and polling API read committed records. An expired job can reuse successful node results. A human approval is a separate database transition. Report files render from the saved results at download time. Cancellation is cooperative between steps. Elapsed time checks cannot preempt a hung native calculation.

apps/api/copilot.py handles read-only questions directly with the same measurement services. Complete analysis enters the worker queue. Deterministic queries use SQLAlchemy bindings. A local model may choose among read metrics for unclear prompts. The provider adapter can order report sentences. Remote requests are restricted to explicitly permitted synthetic summaries and tests. No external delivery or remote data feed is configured.

## Access

| Role | Access |
| --- | --- |
| Admin | Run, import, review bookings, configure rules/providers/schedules, request review, reset synthetic scope |
| Analyst | Run, import, annotate findings, request review |
| Reviewer | Review evidence, approve or reopen final findings and reports |
| Viewer | Browse, ask read questions and download approved reports |

Demo switching deliberately bypasses passwords. Non-demo sessions use PBKDF2, expiring server records, secure cookies and a CSRF header. Memberships are managed with the local CLI. Dataset IDs scope queries and versioned inputs. To protect real data use an independent installation outside this demo. The host operator must configure TLS and access limits. The application audit API is append-only, but database administrators still control the underlying tables.

## Environment

Use .env.example as the contract. scripts/configure.py fills secrets only when creating .env. On Windows native mode adjusts host, port and local paths. In a clean Docker checkout first run the configurator without --native.

| Settings | Use |
| --- | --- |
| APP_ENV, DEMO_MODE | Development shortcut switch. Production rejects demo mode. |
| APP_PORT, API_PORT, APP_TIMEZONE | Native HTTP ports and IST display zone. Compile the web client again after API port changes. Compose uses fixed internal ports. |
| POSTGRES_HOST, POSTGRES_PORT, POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD | SQLAlchemy connection. Native cluster uses 55439. |
| SESSION_SECRET, SESSION_EXPIRE_MINUTES | Server credential material and login lifetime |
| AI_PROVIDER, CLOUD_AI_ENABLED, FORCE_GUIDED_OFFLINE | Initial preference, deployment permission and overriding offline switch |
| OLLAMA_ENABLED, OLLAMA_BASE_URL, OLLAMA_MODEL | Local availability, trusted endpoint and model name |
| GROQ_API_KEY, GROQ_MODEL, GROQ_REASONING_MODEL, GROQ_REASONING_ENABLED | Hosted credential and separately enabled summary model |
| GROQ_MAX_REQUESTS_PER_MINUTE, GROQ_DAILY_REQUEST_BUDGET, GROQ_TOKENS_PER_MINUTE, GROQ_DAILY_TOKEN_BUDGET | Application limits enforced through the shared usage ledger |
| AI_HEALTH_TIMEOUT_SECONDS, AI_INTERACTION_DEADLINE_SECONDS, AI_MAX_RETRIES, AI_CACHE_TTL_SECONDS | Probe timeout, shared time budget, transient retry cap and cache lifetime |
| AGENT_MAX_RETRIES, AGENT_TIMEOUT_SECONDS, AGENT_MAX_CONCURRENT_TASKS | Database retry bound, elapsed step limit and parallelism |
| DEMO_RANDOM_SEED, DEMO_DEVICE_COUNT, DEMO_BOOKING_COUNT, DEMO_WEEKLY_AD_SPOTS | Initial generator inputs. Only defaults are certified by the fixture tests. |
| TIMING_TOLERANCE_MINUTES, DURATION_TOLERANCE_SECONDS | Defaults until overridden in Settings |
| STORAGE_PROVIDER, REPORT_STORAGE_PATH, UPLOAD_STORAGE_PATH | Local storage only. Current code stores snapshots and parsed inputs in SQL and streams downloads. Filesystem paths are reserved, with the report path checked by preflight. |
| LANGSMITH_TRACING, NEXT_TELEMETRY_DISABLED | Leave tracing off and Next telemetry disabled. |

## Implementation choices

The Windows host had Python 3.10, Node 26 and Edge but no Docker, PostgreSQL service or Ollama. The native path uses installed Python and npm-packaged PostgreSQL. Docker targets Python 3.12. SQLite is used only for disposable automated tests. SQLAlchemy Core, NumPy and scikit-learn implement the analytics, with Python CSV and openpyxl handling input. The frontend uses App Router, strict TypeScript, local Inter, Lucide, Radix dialogs, TanStack Query, custom CSS and ECharts. It does not require hosted assets.
