const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  ts = require("typescript");
function loadHelpers(path) {
  const source = fs.readFileSync(path, "utf8");
  const helpers = {};
  new Function(
    "exports",
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  )(helpers);
  return helpers;
}
const helpers = loadHelpers("app/format.ts");
const labels = loadHelpers("app/labels.ts");
test("account and activity labels keep opaque IDs out of the default view", () => {
  const actor = "supabase:aaaaaaaa-1111-4222-a333-444444444444";
  const email = "demo@example.test";
  assert.equal(labels.accountName({ actor, email }), email);
  assert.equal(labels.accountName({ actor }), "My account");
  assert.equal(labels.member(actor, actor), "You");
  assert.equal(labels.member(actor, "other"), "Member · 4444");
  assert.equal(labels.label("b".repeat(32)), "Record");
});
test("route and status identifiers have separate display names", () => {
  assert.equal(new Set(Object.values(labels.pages)).size, 12);
  assert.equal(labels.pages.spotreview, "Ad Verification");
  assert.equal(labels.pages.signalguard, "Data Quality");
  assert.equal(labels.label("waiting_for_review"), "Ready for review");
});
test("missing data differs from zero", () => {
  assert.equal(helpers.fmt(null), "—");
  assert.equal(helpers.fmt(0), "0");
});
test("weekly period", () => {
  assert.equal(helpers.period("2026-12-07"), "1 – 7 Dec 2026");
  assert.equal(helpers.period("2026-12-01"), "25 Nov – 1 Dec 2026");
});
test("format spot counts", () => assert.equal(helpers.fmt(24860), "24,860"));
