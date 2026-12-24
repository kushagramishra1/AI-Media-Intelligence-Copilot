# Configure the existing Supabase project

1. Select the existing project and verify its reference. Take a backup and check for an existing media_suite schema. If it belongs to another app, stop. This migration reserves that schema. It does not move tables from public or copy a local database.
2. From Connect, choose the transaction pooler on port 6543 for DATABASE_URL. Use the session pooler on 5432 or a direct connection for MIGRATION_DATABASE_URL. Set both in a trusted operator terminal. Use the same project and schema owner. The runtime uses psycopg, NullPool, TLS and no prepared statements. The transaction-local search path isolates pooled requests. See [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres).
3. From the repository root in a fresh Python 3.12 virtual environment run the following.

```sh
python -m pip install -r requirements-dev.txt
python -m alembic upgrade head
python -m alembic current
```

Expect 003. Cloud migrations reserve media_suite, revoke public and browser-role access, and enable RLS with no browser policies. Leave this schema outside the Data API exposed schemas. The backend uses the schema owner and enforces membership and scope on every request. Keep owner credentials off the client. Do not use downgrade on production.

4. In Authentication enable email/password, require verification, set the Site URL to the exact production web origin, and restrict redirects to trusted hosts. Use these links in the confirmation and recovery email templates respectively.

```text
{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery
```

The route verifies the token and sets SSR cookies. The Next proxy refreshes SSR sessions. Browser API calls attach a bearer token directly to the same-domain FastAPI service. FastAPI checks the token with Supabase Auth and resolves the workspace role from SQL. See [SSR guidance](https://supabase.com/docs/guides/auth/server-side/nextjs). Check email delivery limits before a meeting.

5. In Storage create **private** buckets named uploads, reports and exports. If a name already exists, review policies and ownership first. Do not reuse a public or shared bucket. Set uploads to a 5,000,000 byte limit and permit application/octet-stream for signed PUTs and server writes. Keep exports and reports private with enough space for generated files. Do not grant browser list/read/write policies. The server validates files before import, stores generated files by workspace and dataset and issues short-lived links after checking approval. Large files go to a user-specific staging path. Review stale staging objects periodically. Do not delete confirmed imports.
6. After web and API setup, sign up, verify email and copy the verified user's UUID from Auth. In a trusted terminal with DATABASE_URL, SUPABASE_URL and SUPABASE_SECRET_KEY run the following with actual UUIDs.

```sh
python -m scripts.cloud_member ADMIN_UUID demo Admin
python -m scripts.cloud_member REVIEWER_UUID demo Reviewer
```

The first command seeds the synthetic meeting workspace once. Reuse the command with Analyst or Viewer, or change demo to a dedicated workspace name for an empty dataset. Never put confidential files into the shared meeting workspace. Membership requires operator access. Signup grants no role. Use a separate reviewer for approval. Protect the operator terminal and remove the migration URL from its environment after use.

7. In Supabase Queues create a Basic logged queue named media_suite_jobs, enable RLS and leave PostgREST queue exposure disabled. Enable Cron and pg_net, then use Vault to add media_suite_origin (the single project HTTPS origin without any path or trailing slash) and media_suite_cron (same random value as CRON_SECRET). Run [SUPABASE_JOBS.sql](SUPABASE_JOBS.sql) in the SQL editor as the owner. Restrict access to Vault, Cron and pg_net request tables. See [scheduled HTTP calls](https://supabase.com/docs/guides/functions/schedule-functions).

Each queued run is a durable database record. Where the queue exists, the trigger sends a run pointer to pgmq. A consumer pops it in the same transaction as the run lease. If Queues is unavailable, omit the queue creation step. The database run table and Cron still provide recovery. A transactional pg_net notification wakes the consumer. Cron checks every minute for missed wakes, due schedules and expired leases. If triggers are unavailable, omit the trigger statement and keep Cron. A trusted external scheduler can instead POST /api/internal/consume with Authorization Bearer plus the shared token. One request runs at most one graph stage. Never use a browser or public query parameter for the secret. If Vercel Deployment Protection is enabled, permit authenticated scheduler traffic via a trusted gateway or the scheduler cannot reach the endpoint.
