// Local-only acceptance check for an already built VERCEL=1 frontend.
// Emulate only the repository's two prefix-preserving rewrites.
const { spawn } = require("node:child_process");
const http = require("node:http");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("../apps/web/node_modules/playwright");
const config = require("../vercel.json");
const root = path.resolve(__dirname, "..");
const env = { ...process.env, VERCEL: "1", NEXT_TELEMETRY_DISABLED: "1" };
for (const key of Object.keys(env))
  if (
    /^(DATABASE_URL|POSTGRES_|SUPABASE_|NEXT_PUBLIC_|SESSION_SECRET|TEST_DB|GROQ_|CRON_SECRET|API_ORIGIN)/.test(
      key,
    )
  )
    delete env[key];
const children = [];
function launch(program, args, cwd) {
  const child = spawn(program, args, {
    cwd,
    env,
    windowsHide: true,
    stdio: "inherit",
  });
  children.push(child);
  return child;
}
const ports = { app: 34390, web: 34391 };
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, "http://localhost").pathname;
  const route = config.rewrites.find((r) =>
    new RegExp("^" + r.source + "$").test(pathname),
  );
  const upstream = http.request(
    {
      hostname: "127.0.0.1",
      port: ports[route.destination.service],
      method: req.method,
      path: req.url,
      headers: req.headers,
    },
    (incoming) => {
      res.writeHead(incoming.statusCode, incoming.headers);
      incoming.pipe(res);
    },
  );
  upstream.on("error", () => {
    res.writeHead(502);
    res.end();
  });
  req.pipe(upstream);
});
(async () => {
  let browser;
  try {
    const python =
      process.env.PYTHON ||
      path.join(
        root,
        process.platform === "win32"
          ? ".venv/Scripts/python.exe"
          : ".venv/bin/python",
      );
    const backend = config.services.app;
    launch(
      python,
      [
        "-m",
        "uvicorn",
        backend.entrypoint,
        "--host",
        "127.0.0.1",
        "--port",
        String(ports.app),
      ],
      path.resolve(root, backend.root),
    );
    // Emulate the runtime binding only in this isolated local Next.js process.
    const binding = config.services.web.bindings[0];
    env[binding.env] = "http://127.0.0.1:" + ports[binding.service] + "/";
    launch(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        String(ports.web),
      ],
      path.resolve(root, config.services.web.root),
    );
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = "http://127.0.0.1:" + server.address().port;
    for (let i = 0; i < 120; i++) {
      if (children.some((c) => c.exitCode !== null))
        throw Error("Service stopped");
      if (
        (await fetch(origin + "/api/health")).ok &&
        (await fetch(origin + "/dashboard")).ok
      )
        break;
      await new Promise((r) => setTimeout(r, 500));
    }
    const start = await fetch(origin + "/", { redirect: "manual" });
    assert.equal(start.status, 307);
    assert.equal(
      new URL(start.headers.get("location"), origin).pathname,
      "/dashboard",
    );
    assert.equal(
      (await (await fetch(origin + "/api/health")).json()).demo,
      false,
    );
    const ready = await fetch(origin + "/api/ready");
    assert.equal(ready.status, 503);
    const flags = await ready.json();
    assert.equal(flags.database, false);
    assert.equal(flags.auth, false);
    assert.equal(flags.storage, false);
    assert.equal(
      (await fetch(origin + "/api/internal/consume", { method: "POST" }))
        .status,
      403,
    );
    assert.equal((await fetch(origin + "/api/session")).status, 503);
    const login = await fetch(origin + "/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-suite": "local" },
      body: JSON.stringify({ role: "Admin" }),
    });
    assert.ok([403, 503].includes(login.status));
    assert.equal(login.headers.get("set-cookie"), null);
    assert.equal((await fetch(origin + "/api/missing")).status, 404);
    for (const path of [
      "/dashboard",
      "/copilot",
      "/spotreview",
      "/signalguard",
      "/investigations",
      "/reports",
      "/settings",
      "/login",
      "/signup",
    ]) {
      const response = await fetch(origin + path, { redirect: "manual" });
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get("content-type"), /text\/html/, path);
      assert.match(await response.text(), /Setup required/, path);
    }
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || "chrome",
      headless: true,
    });
    const page = await browser.newPage();
    const errors = [];
    const assets = new Set();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("requestfailed", (r) => errors.push(r.url()));
    page.on("response", (r) => {
      const path = new URL(r.url()).pathname;
      if (path.startsWith("/_next/")) {
        if (!r.ok()) errors.push(path);
        assets.add(r.request().resourceType());
      }
    });
    const logins = [];
    const readinessRequests = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/api/ready")) readinessRequests.push(r.url());
      if (r.url().endsWith("/api/login")) logins.push(r.url());
    });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(origin);
      assert.equal(await page.title(), "AI Media Intelligence Copilot");
      await page
        .getByText("Setup required", { exact: true })
        .waitFor({ timeout: 45000 });
      await page
        .getByText("Ready", { exact: true })
        .waitFor({ timeout: 45000 });
      assert.equal(await page.getByText("Pending", { exact: true }).count(), 4);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
    }
    assert.equal(logins.length, 0);
    assert.deepEqual(errors, []);
    for (const kind of ["stylesheet", "script", "font"])
      assert.ok(assets.has(kind), "Expected a Next.js " + kind);
    assert.deepEqual(readinessRequests, [], "Expected server-rendered readiness via binding");
    console.log("Verified nine pages and Next.js assets", [...assets]);
    console.log("Same-origin local smoke passed", flags);
  } finally {
    server.close();
    await browser?.close();
    for (const child of children) child.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
