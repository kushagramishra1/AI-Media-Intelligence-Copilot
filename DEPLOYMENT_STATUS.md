# AI Media Intelligence Copilot deployment status

The GitHub import was missing the untracked root vercel.json. The original web-only build also wrote .suite-build where Vercel expected .next. This revision separates local and cloud output and adds a runtime web to app binding (APP_URL). Import main from the repository root and verify this revision in the dashboard.

- Inspected the existing source, migrations, package manifests, worker, scripts and deployment paths.
- Retain local Docker networking, embedded PostgreSQL, .suite-build, local sessions and Ollama for development.
- Cloud uses one repository-root Services configuration. FastAPI owns /api/* including authentication checks. Next.js owns pages and /auth/confirm.
- An earlier CLI deployment tested both services without credentials. It predates the binding and branding changes. It does not establish the current project, URL or release status.
- Local Vercel CLI builds on Windows encountered a symlink permission error in the builder cache. The local routing test runs both applications behind the two configured rewrites. Final edge routing requires the dashboard deployment.
- The current published Vercel schema, 22 backend tests, three Node tests, production build, TypeScript and local same-origin smoke test passed.
- Disposable PostgreSQL reached revision 003 with 26 RLS tables. Supabase Auth, private Storage, production migrations, Cron, queue delivery and Groq remain unverified on live infrastructure. No production data was changed.
- The original local browser rehearsal passed with a disposable dataset and separate screenshot folder. The cloud entrypoint uses no local worker process.
