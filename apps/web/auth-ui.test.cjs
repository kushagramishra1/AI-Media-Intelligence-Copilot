// Render the real cloud form in isolation. All identity calls stay in this page.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const read = (path) => fs.readFileSync(path, "utf8");
const compile = (path) =>
  ts.transpileModule(read(path), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
(async () => {
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const p = await browser.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/*", (r) =>
      r.request().isNavigationRequest()
        ? r.fulfill({
            contentType: "text/html",
            body: '<main id="root"></main>',
          })
        : r.abort(),
    );
    await p.goto("http://127.0.0.1/dashboard");
    await p.addStyleTag({
      content:
        read("app/style.css") + read("app/workspace.css") + "#root{margin:0}",
    });
    await p.addScriptTag({
      content: `window.modules={};window.require=k=>modules[k]; window.process={env:{NODE_ENV:"production"}}`,
    });
    for (const [key, src] of Object.entries({
      react: read("node_modules/react/cjs/react.production.js"),
      "react/jsx-runtime": read(
        "node_modules/react/cjs/react-jsx-runtime.production.js",
      ),
      scheduler: read("node_modules/scheduler/cjs/scheduler.production.js"),
      "react-dom": read("node_modules/react-dom/cjs/react-dom.production.js"),
      client: read("node_modules/react-dom/cjs/react-dom-client.production.js"),
      "lucide-react": read(
        "node_modules/lucide-react/dist/cjs/lucide-react.js",
      ),
      "./brand": compile("app/brand.ts"),
      "./common": "",
      "./supabase": `exports.configured=true;exports.client=()=>({auth:{
 getUser:async()=>({data:{}}),signInWithPassword:async()=>({error:{code:"invalid_credentials"}}),
 signUp:async()=>({}),resend:async()=>({}),resetPasswordForEmail:async()=>({}),verifyOtp:async({token})=>token==="000000"?{error:{code:"otp_expired"}}:({data:{session:{}}}),
 updateUser:async()=>({}),signOut:async()=>({})}})`,
      cloud: compile("app/cloud.tsx"),
    }))
      await p.addScriptTag({
        content: `(()=>{const module={exports:{}},exports=module.exports;\n${src}\nmodules[${JSON.stringify(key)}]=module.exports})()`,
      });
    await p.evaluate(() => {
      const root = modules.client.createRoot(document.querySelector("#root"));
      window.mount = (key) =>
        root.render(
          modules.react.createElement(modules.cloud.CloudGate, {
            initial: "dashboard",
            key,
          }),
        );
      mount("login");
    });
    p.setDefaultTimeout(15000);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const shot = async (name) => {
      for (const width of [1440, 360]) {
        await p.setViewportSize({ width, height: 800 });
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth),
          width,
        );
        await p.screenshot({
          path: ".next/ui-check/" + name + "-" + width + ".png",
        });
      }
    };
    await p.getByLabel("User ID or email").waitFor();
    await shot("Sign-in");
    await p.locator("#identity").fill("member@example.test");
    await p.locator("#password").fill("example-input");
    await click("Show password");
    assert.equal(await p.locator("#password").getAttribute("type"), "text");
    await click("Hide password");
    await click("Sign in");
    await p.getByRole("status").waitFor();
    await click("Sign up");
    await shot("Sign-up");
    await p.locator("#password").fill("example-input");
    await click("Send code");
    await p.locator("#otp").waitFor();
    await shot("Verify");
    await p.locator("#otp").fill("000000");
    await click("Verify code");
    await p.getByText(/incorrect or expired/).waitFor();
    assert.ok(
      await p.getByRole("button", { name: /Resend code in/ }).isDisabled(),
    );
    await p
      .getByRole("button", { name: "Resend code", exact: true })
      .click({ timeout: 120000 });
    await p.getByText("Use the latest email code.").waitFor();
    await click("Change email");
    assert.equal(
      await p.locator("#identity").inputValue(),
      "member@example.test",
    );
    await p.evaluate(() => mount("recovery"));
    await click("Forgot password?");
    await p.locator("#identity").fill("member@example.test");
    await click("Send code");
    await p.locator("#otp").fill("123456");
    await click("Verify code");
    await p.locator("#password").waitFor();
    await shot("Reset");
    await p.locator("#password").fill("example-input");
    await click("Reset password");
    await p.getByText(/Password updated/).waitFor();
    await p.route("**/api/auth/id-login", (route) =>
      route.fulfill({ status: 401, json: {} }),
    );
    await p.locator("#identity").fill("test-id");
    await p.locator("#password").fill("wrong-input");
    await click("Sign in");
    await p.getByText("Incorrect user ID, email or password.").waitFor();
    await p.evaluate(() => mount("registration"));
    await click("Sign up");
    await p.locator("#identity").fill("new@example.test");
    await p.locator("#password").fill("example-input");
    await click("Send code");
    await p.locator("#otp").fill("123456");
    await Promise.all([p.waitForEvent("framenavigated"), click("Verify code")]);
    assert.equal(new URL(p.url()).pathname, "/dashboard");
    assert.deepEqual(errors, []);
    console.log(
      "Auth component controls passed with simulated identity responses",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
