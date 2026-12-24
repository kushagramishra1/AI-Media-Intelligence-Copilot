const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("fs");
const url = process.env.SUITE_URL || "http://127.0.0.1:3000";
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true }),
    page = await browser.newPage({ viewport: { width: 1584, height: 992 } });
  page.setDefaultTimeout(45000);
  const errors = [];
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
  const click = (s) =>
    page.getByRole("button", { name: s, exact: true }).first().click();
  const open = async (p) => {
    await page.goto(url + "/" + p);
    await page.locator("article").waitFor();
    const logo = page.locator(".word");
    assert.equal(await logo.textContent(), "AI Media Intelligence Copilot");
    assert.ok(await logo.evaluate((el) => el.scrollWidth <= el.clientWidth));
  };
  const path = "../../docs/screenshots/";
  try {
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
      for (const width of [1584, 1440, 1366, 1024, 390]) {
        await page.setViewportSize({
          width,
          height: { 1584: 992, 1440: 900, 1366: 768, 1024: 900, 390: 844 }[
            width
          ],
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
    await click("View query");
    await text("SELECT");
    await page.keyboard.press("Escape");
    await open("dashboard");
    await click("Run complete analysis");
    await text("Management report");
    await click("Request review");
    await text("Switch to Reviewer");
    await page.keyboard.press("Escape");
    await open("spotreview");
    await click("View log");
    await page.getByRole("dialog").locator("pre").waitFor();
    await page.keyboard.press("Escape");
    await click("Mark reviewed");
    await page.locator("textarea").fill("Check approved creative");
    await click("Confirm");
    await text("Review saved");
    await page.reload();
    await text("Check approved creative");
    await open("signalguard");
    await click("Open investigation");
    await text("Original evidence");
    await open("signalguard");
    await click("Simulate incident");
    await click("Gap");
    await text("Remove simulation");
    await page.getByText(/Remove simulation/).click();
    await text("8,420");
    await open("reports");
    await page.locator(".profile").click();
    await click("Reviewer");
    await page.locator(".profile").filter({ hasText: "Reviewer" }).waitFor();
    await click("Approve");
    await text("Download approved report");
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByText("PDF", { exact: true }).click(),
    ]);
    assert.equal(await file.failure(), null);
    console.log("PDF", file.suggestedFilename());
    await open("audit");
    await text("Approval");
    await page.locator(".profile").click();
    await click("Admin");
    await page.locator(".profile").filter({ hasText: "Admin" }).waitFor();
    await open("sources");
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
    await text("Booking X-1");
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
