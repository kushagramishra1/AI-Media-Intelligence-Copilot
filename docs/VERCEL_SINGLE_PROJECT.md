# One Vercel project

## Routing and internal calls

Both services have public routes. FastAPI receives /api/* with the prefix intact. Next.js serves all other paths, including /auth/confirm. The Next.js page function calls the FastAPI readiness endpoint over the web → app binding. It sends only boolean status flags to the page. Authenticated browser traffic goes directly to /api/* with a Supabase access token.

Vercel supplies APP_URL at runtime. Leave it out of environment files, build settings and middleware. The browser can request /api/ready directly if the binding is unavailable. Local standalone Next.js and Compose still use their existing development rewrites.

From the repository root run `vercel dev --local --listen 127.0.0.1:34911` to start both services. Open /dashboard and check /api/health on that origin. When the binding works, the server renders the readiness flags without a second browser request to /api/ready. A 503 from /api/ready is expected before setup.

## First build

1. Open Add New > Project in Vercel and import kushagramishra1/AI-Media-Intelligence-Copilot once. Select the multi-service import. If the project already exists, reconnect the repository in its Git settings instead.
2. Use ai-media-intelligence-copilot as the project name and main for production. Verify vercel.json on that branch. Clear any old apps/web root and project-wide Next.js override.
3. Configure the following settings. Keep system variables enabled and application variables empty.

| Setting | Value |
|---|---|
| Root Directory | Repository root (./) |
| Project framework | Services auto-detection from vercel.json. If prompted for a single framework select Other and leave overrides off. |
| Project install, build and output | All default, no overrides |
| web | apps/web, Next.js, npm install, npm run build, .next |
| app | ., FastAPI, apps.api.main:app, Python 3.12 via .python-version, automatic requirements.txt installation, no build command or output directory |
| Node | 26.x as tested locally |

4. Click Deploy. Confirm both services in the build log. The first rule forwards /api/* unchanged to Python. The second serves every remaining page, including /auth/confirm, from Next.js. Do not add a project-wide Next.js build command, external API origin, Docker runtime or static export.
5. Check /api/health for 200 and /api/ready for 503 with pending flags. Opening / redirects to /dashboard and shows setup until configuration is complete. A frontend-only build cannot serve the health endpoint.
6. Follow [Supabase setup](SUPABASE_SETUP.md) for the existing database, private buckets, Auth templates and scheduler. Enter [environment variables](ENVIRONMENT_VARIABLES.md) in this same project's settings. Keep migration credentials in the operator shell. Redeploy to bake in the two public variables.
7. Verify signup and provision the first administrator and a reviewer. Finish Cron configuration with the same public origin. Add [Groq](GROQ_SETUP.md) only when desired and redeploy this project. Run [acceptance tests](PRODUCTION_TESTING.md).

Services is beta on all plans. Verify plan eligibility for business use and current quotas before a meeting. Vercel's documented Python limit is 500 MB uncompressed, and Hobby's function limit is 300 seconds. The 4.5 MB request/response limit motivates direct upload above 4 MB and temporary signed export links. The app retains its 5 MB input cap. No large function add-on is configured.

Vercel Queues includes 1,000,000 Hobby operations, metered in 4 KiB units. Published on-demand pricing is regional ($0.60–$0.96 per million operations). This implementation uses Supabase's Postgres queue and database leases to keep dispatch transactional with the existing SQL run records. No Vercel queue subscription is needed. PostgreSQL storage, function time, network traffic and Cron still consume project quotas. Verify project-specific capacity before enabling schedules.

References include [Services](https://vercel.com/docs/services), [FastAPI](https://vercel.com/docs/frameworks/backend/fastapi), [function limits](https://vercel.com/docs/functions/limitations), [queue pricing](https://vercel.com/docs/queues/pricing) and [Supabase Queues](https://supabase.com/docs/guides/queues).
