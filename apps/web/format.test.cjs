const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  ts = require("typescript");
const source = fs.readFileSync("app/format.ts", "utf8");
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
test("missing data differs from zero", () => {
  assert.equal(helpers.fmt(null), "—");
  assert.equal(helpers.fmt(0), "0");
});
test("weekly period", () => {
  assert.equal(helpers.period("2026-12-07"), "1 – 7 Dec 2026");
  assert.equal(helpers.period("2026-12-01"), "25 Nov – 1 Dec 2026");
});
test("format spot counts", () => assert.equal(helpers.fmt(24860), "24,860"));
