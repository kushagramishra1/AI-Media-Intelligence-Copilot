# Cloud configuration

Vercel injects APP_URL only into the web service at runtime through the app binding. Never add it manually or expose it as a public variable.

The first single-project deployment uses zero custom variables. For full operation supply NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, DATABASE_URL, SUPABASE_SECRET_KEY and CRON_SECRET. Groq is optional. Use the Vercel dashboard to set these later for each appropriate environment. Keep automatic system variables enabled. Rebuild the project after changes.

| Web variable | Value |
|---|---|
| NEXT_PUBLIC_SUPABASE_URL | HTTPS project URL from the existing Supabase project |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Publishable key. An injected NEXT_PUBLIC_SUPABASE_ANON_KEY also works for legacy projects. |


Use the Supabase Connect dialog for the URL and database strings. Use Settings > API Keys for publishable and secret keys. Generate CRON_SECRET in a password manager and copy it to the Vercel environment and Supabase Vault. Groq credentials come from its developer console.

Only publishable values belong under NEXT_PUBLIC_. Keep secrets server-only. Scope to the Python service when supported. Otherwise treat both server runtimes as trusted. Never paste a backend key into a public variable. No frontend CORS allowlist is needed because the browser calls same-origin routes. Auth email links use the Supabase Site URL.

| Backend variable | Purpose |
|---|---|
| DATABASE_URL | Transaction pooler URL. POSTGRES_URL is a fallback. Percent-encode special characters in the password. TLS required. |
| SUPABASE_URL | Existing project URL. Falls back to NEXT_PUBLIC_SUPABASE_URL on the backend. |
| SUPABASE_SECRET_KEY | Server secret. Legacy SUPABASE_SERVICE_ROLE_KEY supported. |
| CRON_SECRET | Random token of at least 32 characters shared only with Supabase Vault. |
| APP_ENV, DEMO_MODE | Use production and false. Cloud execution always disables local demo login. |
| AI_PROVIDER | groq or guided. Groq requires synthetic scope, consent and credentials. |
| CLOUD_AI_ENABLED | Explicit opt-in. Defaults to false. |
| FORCE_GUIDED_OFFLINE | true prevents external model calls. |
| GROQ_API_KEY | Optional, server only |
| GROQ_MODEL | openai/gpt-oss-20b |
| GROQ_REASONING_MODEL | openai/gpt-oss-120b, used for reports with GROQ_REASONING_ENABLED=true |
| AI_INTERACTION_DEADLINE_SECONDS | Optional, defaults to 20. Existing GROQ_* budget controls in the root example still apply. |

API_ORIGIN is ignored on Vercel. Do not set NEXT_PUBLIC_API_URL. MIGRATION_DATABASE_URL (or POSTGRES_URL_NON_POOLING) belongs only on the operator machine. SESSION_SECRET is for legacy local login. Supabase validates hosted sessions. No FRONTEND_URL is consumed. Never deploy TEST_DB, the local .env, private keys or any local demo passwords. Use separate preview credentials or leave previews unconfigured.

See apps/web/.env.example and apps/api/.env.example. Keep root .env.example for the native and Docker demos. Local PostgreSQL supports POSTGRES_HOST, POSTGRES_PORT, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB and POSTGRES_SSLMODE (default prefer).
