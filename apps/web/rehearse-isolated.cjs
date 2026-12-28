// Windows rehearsal for the pre-seeded local demo fixture. Never use the active database.
const { spawn, execFileSync } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { once } = require("node:events");
const { copyFileSync, mkdtempSync, rmSync } = require("node:fs");
const { createServer } = require("node:net");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");

async function rehearse() {
  const root = resolve(__dirname, "../..");
  const venv = join(root, ".venv");
  const python = execFileSync(
    join(venv, "Scripts", "python.exe"),
    ["-c", "import sys;print(sys._base_executable)"],
    { encoding: "utf8" },
  ).trim();
  const guard = createServer();
  const port = process.argv.includes("--additional") ? 8012 : 8011;
  guard.listen(port, "127.0.0.1");
  await once(guard, "listening");
  await new Promise((done) => guard.close(done));
  const dir = mkdtempSync(join(tmpdir(), "media-ui-"));
  const db = join(dir, "demo.db");
  const url = "sqlite:///" + db.replaceAll("\\", "/");
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) =>
      /^(SYSTEMROOT|WINDIR|PATH|LOCALAPPDATA|APPDATA|USERPROFILE|TEMP|TMP|COMSPEC|PROGRAMFILES|PROGRAMFILES\(X86\)|PATHEXT|SYSTEMDRIVE|HOMEDRIVE|HOMEPATH)$/i.test(
        key,
      ),
    ),
  );
  Object.assign(env, {
    TEST_DB: url,
    DATABASE_URL: url,
    TEST_API: "http://127.0.0.1:" + port,
    DEMO_MODE: "true",
    FORCE_GUIDED_OFFLINE: "true",
    SESSION_SECRET: randomBytes(32).toString("hex"),
    PYTHONPATH: join(venv, "Lib", "site-packages"),
    SUITE_URL: "http://127.0.0.1:3000",
    REHEARSAL_OUTPUT: ".next/ui-check/",
  });
  const services = [];
  function service(...args) {
    const child = spawn(python, ["-m", ...args], {
      env,
      cwd: root,
      stdio: "inherit",
      windowsHide: true,
    });
    services.push(child);
    return child;
  }
  try {
    copyFileSync(join(root, "data-test.db"), db);
    const api = service(
      "uvicorn",
      "apps.api.main:app",
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--log-level",
      "error",
    );
    let ready = false;
    for (let i = 0; i < 100 && api.exitCode === null; i++) {
      await delay(500);
      try {
        const response = await fetch(env.TEST_API + "/api/health", {
          signal: AbortSignal.timeout(1500),
        });
        if (response.ok && (await response.json()).demo) {
          ready = true;
          break;
        }
      } catch {}
    }
    if (!ready || api.exitCode !== null)
      throw Error("Isolated demo API unavailable");
    // Keep the queue paused for deterministic cancel and resume checks.
    const paused = process.argv.includes("--additional");
    if (!paused) service("apps.worker.main");
    const run = spawn(
      process.execPath,
      ["rehearse.cjs", ...process.argv.slice(2)],
      {
        env,
        cwd: __dirname,
        stdio: paused ? ["inherit", "inherit", "inherit", "ipc"] : "inherit",
        windowsHide: true,
      },
    );
    if (paused)
      run.once("message", (msg) => {
        if (msg === "resume-worker") service("apps.worker.main");
      });
    const [code] = await once(run, "exit");
    if (code !== 0) throw Error("Frontend rehearsal failed");
  } finally {
    for (const child of services) {
      if (child.exitCode === null && child.signalCode === null) {
        const closed = once(child, "close");
        child.kill();
        await closed;
      }
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
rehearse().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
