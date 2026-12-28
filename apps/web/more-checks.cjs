const assert = require("node:assert/strict");
module.exports = async function exercise({ page, click, open, text, url }) {
  const bad = [];
  const verify = (v, s) => {
    console.log(v ? "PASS" : "FAIL", s);
    if (!v) bad.push(s);
  };
  const button = (s) =>
    page.getByRole("button", { name: s, exact: true }).first();
  const route = async (name) =>
    page.waitForURL((u) => u.pathname === "/" + name);
  const close = async () => {
    await click("Close");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  };
  const nav = async (name, dest) => {
    await page
      .locator("aside")
      .getByRole("button", { name, exact: true })
      .click();
    await route(dest);
  };
  const role = async (name) => {
    await page.locator(".profile").click();
    await click(name);
    await page.locator(".profile").filter({ hasText: name }).waitFor();
  };
  await open("dashboard");
  await text("24,860");
  for (const [selector, dest] of [
    [".kpi:nth-child(1)", "analytics"],
    [".kpi:nth-child(2)", "spotreview"],
    [".kpi:nth-child(3)", "signalguard"],
    [".kpi:nth-child(4)", "spotreview"],
    [".attention .jump:nth-of-type(1)", "spotreview"],
    [".attention .jump:nth-of-type(2)", "signalguard"],
    [".attention .jump:nth-of-type(3)", "investigations"],
    [".donut", "spotreview"],
    ["article .records tbody tr:first-child", "investigations"],
    [".badge", "sources"],
  ]) {
    await page.locator(selector).first().click();
    await route(dest);
    console.log("Drill-down", selector, dest);
    await nav("Overview", "dashboard");
  }
  await click("Upload Data");
  await route("sources");
  await nav("Overview", "dashboard");
  await click("View Reports");
  await route("reports");
  await nav("Media Analytics", "analytics");
  await text("24,860");
  for (const key of ["brand", "channel", "market", "genre"]) {
    const select = page.getByLabel("Filter by " + key);
    await select.locator("option").nth(1).waitFor({ state: "attached" });
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes("analytics?") &&
          r.url().includes(key + "=") &&
          r.status() === 200,
      ),
      select.selectOption({ index: 1 }),
    ]);
    await click("Clear filters");
    await text("24,860");
  }
  await page.getByLabel("Prime time").check();
  await click("Clear filters");
  await text("24,860");
  const sort = page.locator("th button").first();
  await sort.click();
  assert.equal(await sort.locator("..").getAttribute("aria-sort"), "ascending");
  await sort.click();
  assert.equal(
    await sort.locator("..").getAttribute("aria-sort"),
    "descending",
  );
  await nav("Ad Verification", "spotreview");
  await text("10 seconds shorter");
  const kpi = (i) => page.locator(".kpi").nth(i).click();
  await kpi(0);
  await text("Review queue (1000)");
  await kpi(1);
  await text("Review queue (942)");
  const matched = await page.locator(".queue b").first().innerText();
  await page.locator(".queue button").first().click();
  await click("Open issue");
  await route("investigations");
  const linked = await page.locator(".issue-detail .jump").innerText();
  console.log("Issue link", matched, linked);
  verify(
    linked.includes(matched),
    "New issue never shows a cached unrelated record",
  );
  await page.locator(".issue-detail .jump").click();
  await route("spotreview");
  await page.locator(".evidence").waitFor();
  verify(
    (await page.locator(".queue.chosen b").innerText()).includes(matched) &&
      (await page.locator(".evidence h2").innerText()).includes(matched),
    "Matched issue opens correct scheduled ad",
  );
  await page.reload();
  await page.locator(".evidence h2").waitFor();
  verify(
    (await page.locator(".evidence h2").innerText()).includes(matched),
    "Reload preserves selection",
  );
  await kpi(2);
  await text("Review queue (58)");
  await page.locator(".queue input").first().check();
  await page.getByPlaceholder("Search ads").fill("no-such-record");
  verify(
    !(await button("Assign 1").isVisible()),
    "Search clears hidden bulk selections",
  );
  await click("Clear filters");
  await page
    .getByLabel("Issue", { exact: true })
    .selectOption("Duration mismatch");
  await text("Review queue (12)");
  await page.locator(".queue button").nth(1).click();
  await click("Mark reviewed");
  await page.getByPlaceholder("Review note").fill("unsent draft");
  await close();
  await click("Mark reviewed");
  assert.equal(
    await page.getByPlaceholder("Review note").inputValue(),
    "unsent draft",
  );
  await close();
  await nav("Data Quality", "signalguard");
  await text("8,420");
  for (let i = 0; i < 4; i++) {
    await kpi(i);
    await page.getByRole("dialog").waitFor();
    await close();
  }
  await page.getByLabel("Time range").selectOption("Incident context");
  await page.locator("tbody tr").nth(1).press("Enter");
  await page
    .locator(".incident")
    .getByRole("heading", { name: "Missing data", exact: true })
    .waitFor();
  await page.getByText("Advanced Details", { exact: true }).click();
  await page.locator(".incident .facts").first().waitFor();
  await nav("Ask AI", "copilot");
  await text("1,240");
  await click("View records");
  await route("analytics");
  await nav("Ask AI", "copilot");
  await text("1,240");
  await click("New chat");
  let release;
  const hold = new Promise((r) => (release = r));
  const delay = async (route) => {
    const response = await route.fetch({
      url: process.env.TEST_API + "/api/conversations",
    });
    await hold;
    await route.fulfill({ response }).catch(() => {});
  };
  await page.route("**/api/conversations", delay, { times: 1 });
  await click("Show ads shorter than booked.");
  await button("Cancel request").waitFor();
  await click("New chat");
  release();
  await page.waitForTimeout(650);
  await button("Cancel request").waitFor({ state: "hidden" });
  verify(
    await page.locator(".welcome").isVisible(),
    "New chat discards pending response",
  );
  await click("Saved chats");
  await page.locator("[role=dialog] .jump").first().click();
  await page.locator(".bubble").waitFor();
  await nav("Issue Management", "investigations");
  await page.getByPlaceholder("Search issues").fill("no-such-issue");
  await text("No matching records");
  await page.getByPlaceholder("Search issues").fill("");
  await role("Viewer");
  await nav("Ad Verification", "spotreview");
  await text("10 seconds shorter");
  verify(
    (await page.locator(".queue input:enabled").count()) === 0,
    "Viewer cannot start assignments",
  );
  await nav("Data Quality", "signalguard");
  await text("8,420");
  assert.ok(await button("Simulate incident").isDisabled());
  await role("Reviewer");
  verify(
    await button("Simulate incident").isDisabled(),
    "Reviewer cannot start simulations",
  );
  await nav("Issue Management", "investigations");
  await page.locator("select[name=status]").waitFor();
  verify(
    !(await page.locator("option[value=Approved]:enabled").count()) &&
      !(await page
        .locator("select[name=status]")
        .evaluate((el) =>
          Array.from(el.options).some(
            (o) => o.value === "Approved" && !o.disabled,
          ),
        )),
    "Only resolved issues can be approved",
  );
  async function updateIssue(status, note) {
    await page.locator("select[name=status]").selectOption(status);
    await page.locator("textarea[name=note]").fill(note);
    await click("Save update");
    await text(note);
  }
  await updateIssue("Information requested", "Checking source");
  await updateIssue("Resolved", "Resolution verified");
  await updateIssue("Approved", "Review verified");
  await updateIssue("Reopened", "Follow up needed");
  await role("Admin");
  await nav("Settings", "settings");
  await page.getByRole("button", { name: "Reset demo" }).waitFor();
  page.once("dialog", (d) => d.dismiss());
  await click("Reset demo");
  await nav("Data & Uploads", "sources");
  await page
    .locator("input[type=file]")
    .setInputFiles("../../samples/invalid.csv");
  await click("Preview");
  await text("need correction");
  await click("Recheck mapping");
  await text("need correction");
  for (const kind of ["devices", "telemetry"]) {
    await page.locator("#dataType").selectOption(kind);
    await page
      .locator("#upload")
      .setInputFiles("../../samples/" + kind + ".csv");
    await click("Preview");
    await button("Confirm import").waitFor();
    await page.getByText("Preview rows", { exact: true }).click();
    await click("Confirm import");
    await route("dashboard");
    await nav("Data & Uploads", "sources");
  }
  await page
    .locator(".dataset")
    .filter({ hasText: "Sample data" })
    .getByRole("button", { name: "Use version" })
    .click();
  await route("dashboard");
  await text("24,860");
  await click("Run Analysis");
  await click("Cancel");
  await text("Cancelled");
  await click("Retry");
  await button("Cancel").waitFor();
  process.send("resume-worker");
  await text("Management report");
  await text("Validated");
  await close();
  await nav("Reports", "reports");
  await page.locator(".run-item").first().click();
  await page.locator(".report .jump").first().click();
  await route("analytics");
  await nav("Automation", "workflows");
  const schedule = page.locator("[data-preset]").first();
  await schedule.locator("select").selectOption("3");
  await schedule.locator("input[type=time]").fill("14:25");
  await schedule.locator("input[name=enabled]").check();
  await schedule.locator("input[name=on_import]").check();
  await click("Save schedule");
  await text("Next run");
  await page.reload();
  await text("Next run");
  assert.equal(
    await schedule.locator("input[type=time]").inputValue(),
    "14:25",
  );
  assert.ok(await schedule.locator("input[name=on_import]").isChecked());
  await schedule.locator("input[name=enabled]").uncheck();
  await schedule.locator("input[name=on_import]").uncheck();
  await click("Save schedule");
  await schedule.getByText("Schedule paused").waitFor();
  assert.deepEqual(bad, []);
};
