const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("fs");
const url = process.env.SUITE_URL || "http://127.0.0.1:3000";
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true }),
    page = await browser.newPage({ viewport: { width: 1584, height: 992 } });
  if (
    !/^http:\/\/127\.0\.0\.1:801[12]$/.test(process.env.TEST_API || "") ||
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(url)
  ) {
    await browser.close();
    throw Error("Use the isolated local test services.");
  }
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      !message.text().includes("Failed to load resource")
    )
      errors.push(message.text());
  });
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && r.status() != 401)
      console.error(r.status(), r.url());
  });
  await page.route("**/*", async (route) => {
    let u = route.request().url();
    if (!u.startsWith(url)) return route.abort();
    if (process.env.TEST_API && u.startsWith(url + "/api/"))
      return route.continue({ url: u.replace(url, process.env.TEST_API) });
    return route.continue();
  });
  const text = (s) =>
    page
      .getByText(s, { exact: false })
      .filter({ visible: true })
      .first()
      .waitFor();
  const click = async (s) => {
    await page.getByRole("button", { name: s, exact: true }).first().click();
    console.log("Clicked", s);
  };
  const open = async (p) => {
    await page.goto(url + "/" + p);
    await page.locator("article").waitFor();
    const logo = page.locator(".word");
    assert.equal(await logo.textContent(), "AI Media Intelligence Copilot");
    assert.ok(await logo.evaluate((el) => el.scrollWidth <= el.clientWidth));
  };
  const path = process.env.REHEARSAL_OUTPUT || "../../docs/screenshots/";
  const downloadButton = async (label) => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      click(label),
    ]);
    assert.equal(await file.failure(), null);
    assert.ok(fs.statSync(await file.path()).size > 0);
  };
  fs.mkdirSync(path, { recursive: true });
  const widths = [1920, 1584, 1440, 1366, 1280, 1024, 768, 390, 360];
  async function checkLayout(name) {
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator("article pre").count(), 0);
    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
      await page.waitForTimeout(160);
      const delta = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert.equal(delta, 0, name + " at " + width);
      if ([360, 1440].includes(width))
        await page.screenshot({ path: path + name + "-" + width + ".png" });
    }
    await page.setViewportSize({ width: 1584, height: 992 });
    console.log("Layout", name, widths.length);
  }
  try {
    if (process.argv.includes("--additional")) {
      await require("./more-checks.cjs")({ page, click, open, text, url });
      assert.deepEqual(errors, []);
      console.log("Extended checks passed");
      return;
    }
    for (const [p, name, marker] of [
      ["dashboard", "Dashboard", "24,860"],
      ["copilot", "AI-Copilot", "1,240"],
      ["spotreview", "SpotReview", "10 seconds shorter"],
      ["signalguard", "SignalGuard", "8,420"],
    ]) {
      await open(p);
      await text(marker);
      if (p !== "spotreview") await page.locator("canvas").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const width of widths) {
        await page.setViewportSize({
          width,
          height: {
            360: 800,
            768: 1024,
            1280: 720,
            1920: 1080,
            1584: 992,
            1440: 900,
            1366: 768,
            1024: 900,
            390: 844,
          }[width],
        });
        await page.waitForTimeout(450);
        const delta = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        console.log(p, width, delta);
        assert.equal(delta, 0);
        await page.screenshot({
          path: path + name + (width === 1584 ? "" : "-" + width) + ".png",
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 1584, height: 992 });
    }
    await open("copilot");
    await click("Break Nilora Tea down by day.");
    await text("recorded 1,240");
    await downloadButton("Export chart");
    await click("How this was calculated");
    await text("Daily totals");
    await page.getByText("Calculation details", { exact: true }).click();
    await text("SELECT");
    await page.keyboard.press("Escape");
    await click("Compare it with the previous seven days.");
    await text("1,051");
    await click("Show ads shorter than booked.");
    await text("12 ads shorter");
    await click("Show high-priority device alerts.");
    await text("18 high-priority devices");
    await click("Retry");
    await text("18 high-priority devices");
    await click("New chat");
    await click("Saved chats");
    await page.keyboard.press("Escape");
    await open("dashboard");
    await click("Run Analysis");
    await text("Management report");
    await click("Request review");
    await text("Switch to Reviewer");
    await page.keyboard.press("Escape");
    await open("spotreview");
    await page.getByPlaceholder("Search ads").fill("nothing-matches-this");
    await text("No ads match");
    await click("Clear filters");
    await page.getByRole("combobox", { name: "Issue" }).selectOption("");
    await click("Next");
    await click("Previous");
    await click("View log");
    await page.getByRole("dialog").locator(".facts").first().waitFor();
    await page.keyboard.press("Escape");
    await click("Mark reviewed");
    await page.locator("textarea").fill("Check approved creative");
    await click("Confirm");
    await text("Review saved");
    await page.reload();
    await text("Check approved creative");
    await click("Reopen");
    await page.locator("textarea").fill("Verify timing again");
    await click("Confirm");
    await text("Verify timing again");
    await page.locator("article input[type=checkbox]").first().check();
    await click("Assign 1");
    await page.getByPlaceholder("Owner").fill("Analyst");
    await page.locator("textarea").fill("Check the source");
    await click("Confirm");
    await text("Check the source");
    await open("signalguard");
    await click("Open issue");
    await text("Supporting Details");
    await page.getByText("Supporting Details", { exact: true }).click();
    await page.locator("textarea[name=note]").fill("Verified event counts");
    await page.locator("select[name=status]").selectOption("Investigating");
    await click("Save update");
    await text("Verified event counts");
    await downloadButton("Export case note");
    await open("signalguard");
    for (const kind of ["Gap", "Spike", "Duplicate"]) {
      await click("Simulate incident");
      await click(kind);
      await text("Remove simulation");
      await page.getByText(/Remove simulation/).click();
      await page.getByText(/Remove simulation/).waitFor({ state: "hidden" });
      await text("8,420");
    }
    await open("reports");
    await page.locator(".profile").click();
    await click("Reviewer");
    await page.locator(".profile").filter({ hasText: "Reviewer" }).waitFor();
    await click("Approve");
    await text("Download approved report");
    await page
      .getByText("How this report was calculated", { exact: true })
      .click();
    await checkLayout("Reports");
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByText("PDF", { exact: true }).click(),
    ]);
    assert.equal(await file.failure(), null);
    console.log("PDF", file.suggestedFilename());
    for (const format of ["PPTX", "XLSX", "CSV"]) {
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByText(format, { exact: true }).click(),
      ]);
      assert.equal(await download.failure(), null);
      assert.ok(fs.statSync(await download.path()).size > 0);
      console.log("Downloaded", format);
    }
    await click("Reopen");
    await text("Download draft");
    await open("audit");
    await text("Approval");
    await page.getByLabel("Search activity").fill("impossible-filter");
    await text("No matching activity");
    await click("Clear");
    await click("Next");
    await click("Previous");
    await page.getByLabel("Filter activity").selectOption("Reports & reviews");
    await text("Approval");
    await click("Clear");
    await page.locator(".activity-entry summary").first().click();
    await checkLayout("Activity");
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"], { origin: url });
    await click("Copy event ID");
    await text("Copied");
    await page.locator(".profile").click();
    await click("Admin");
    await page.locator(".profile").filter({ hasText: "Admin" }).waitFor();
    for (const p of [
      "analytics",
      "investigations",
      "agents",
      "settings",
      "workflows",
    ]) {
      await open(p);
      console.log("Opened", p);
      await page.locator("article section").first().waitFor();
      await checkLayout(p);
      if (p === "analytics") {
        await downloadButton("Export PNG");
        await downloadButton("Daily CSV");
      }
      if (p === "agents") {
        await page
          .locator("summary")
          .filter({ hasText: "Step history" })
          .first()
          .click();
        await text("Plan analysis");
        await page
          .getByText("Technical details", { exact: true })
          .first()
          .click();
        await text("Orchestrator");
      }
      if (p === "settings") {
        await page.locator("select[name=provider]").selectOption("guided");
        await click("Save preferences");
        await text("bookings needing review");
        await click("Test connection");
        await page.getByText("Advanced", { exact: true }).click();
        await text("Average latency");
      }
    }
    await click("Save schedule");
    await text("Schedule saved");
    for (const preset of ["Reconciliation", "Device checks", "Weekly report"]) {
      await open("workflows");
      const panel = page.locator('[data-preset="' + preset + '"]');
      await panel.getByRole("button", { name: "Test run" }).click();
      await page
        .getByRole("dialog")
        .getByText("Management report", { exact: true })
        .waitFor();
      await page
        .getByRole("dialog")
        .getByText("Validated", { exact: true })
        .first()
        .waitFor();
      console.log("Preset", preset);
      await page.keyboard.press("Escape");
    }
    await open("sources");
    await text("Upload files");
    await checkLayout("Uploads");
    await page
      .locator("input[type=file]")
      .setInputFiles("../../samples/bookings.csv");
    await click("Preview");
    await click("Confirm import");
    await text("Upload playouts");
    await open("sources");
    await page.locator("select").first().selectOption("playouts");
    await page
      .locator("input[type=file]")
      .setInputFiles("../../samples/playouts.xlsx");
    await click("Preview");
    await click("Confirm import");
    await page.waitForURL("**/dashboard");
    await open("spotreview");
    await text("Scheduled ad X-1");
    await open("sources");
    await page
      .locator(".dataset")
      .filter({ hasText: "Sample data" })
      .getByRole("button", { name: "Use version" })
      .click();
    await page.waitForURL("**/dashboard");
    await text("24,860");
    await click("Notifications");
    await page.locator('[role="dialog"] .jump').first().click();
    await text("Analysis Progress");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /Latest analysis/ }).click();
    await page.getByRole("dialog").locator(".snapshot summary").first().click();
    await text("Reporting week");
    await click("Close");
    await page.getByLabel("Week ending").fill("2026-11-30");
    await text("21,300");
    await page.getByRole("button", { name: /Return to latest/ }).click();
    await text("24,860");
    await page.getByPlaceholder("Ask AI").fill("Show my reports");
    await click("Send question");
    await text("Open Reports to see");
    await click("Open reports");
    await page.waitForURL(/\/reports(\?|$)/);
    await open("dashboard");
    await click("Collapse sidebar");
    await page.reload();
    await click("Expand sidebar");
    for (const label of [
      "Analysis History",
      "Automation",
      "Activity Log",
      "Issue Management",
      "Data & Uploads",
      "Reports",
      "Data Quality",
      "Ad Verification",
      "Ask AI",
      "Media Analytics",
      "Overview",
      "Settings",
    ]) {
      await page
        .locator("aside")
        .getByRole("button", { name: label, exact: true })
        .click();
      await page
        .locator("aside button.active")
        .filter({ hasText: label })
        .waitFor();
      console.log("Navigation", label);
    }
    await click("Switch demo identity");
    await click("Viewer");
    await page.locator(".profile").filter({ hasText: "Viewer" }).waitFor();
    await open("dashboard");
    assert.ok(
      await page.getByRole("button", { name: "Run Analysis" }).isDisabled(),
    );
    await page.locator(".profile").click();
    await click("Analyst");
    await page.locator(".profile").filter({ hasText: "Analyst" }).waitFor();
    await open("signalguard");
    await page.getByRole("button", { name: /Source events/ }).click();
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Escape");
    await open("sources");
    for (const kind of ["bookings", "playouts", "devices", "telemetry"]) {
      await page.locator("select").first().selectOption(kind);
      for (const ext of ["csv", "xlsx"]) {
        const [file] = await Promise.all([
          page.waitForEvent("download"),
          page.locator('a[href$="/' + kind + "/" + ext + '"]').click(),
        ]);
        assert.equal(await file.failure(), null);
        console.log("Template", kind, ext);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await click("Menu");
    await page.screenshot({ path: path + "Mobile-navigation.png" });
    await page.keyboard.press("Escape");
    await page.locator("aside.visible").waitFor({ state: "hidden" });
    await click("Menu");
    await page
      .locator("aside.visible")
      .getByRole("button", { name: "Overview", exact: true })
      .click();
    await text("24,860");
    await page.locator("aside.visible").waitFor({ state: "hidden" });
    await click("Menu");
    assert.equal(
      await page.getByRole("button", { name: "Activity Log" }).count(),
      0,
    );
    await page.keyboard.press("Escape");
    const failOnce = (route) =>
      route.fulfill({ status: 503, json: { detail: "Temporary test outage" } });
    await page.route("**/api/dashboard?*", failOnce, { times: 1 });
    await page.setViewportSize({ width: 1280, height: 720 });
    await open("dashboard");
    await text("Temporary test outage");
    await click("Try again");
    await text("24,860");
    console.log("Browser rehearsal passed");
    assert.deepEqual(errors, []);
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(0, 1300));
    await page.screenshot({ path: path + "debug.png" });
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
