import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("mobile directory, archive, independent rooms and offline scorecard", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.getByText("Simulations", { exact: true }).click();
  for (const id of ["demo", "sim-mum-del", "sim-che-blr"])
    await expect(page.locator('main a[href="/matches/' + id + '"]').first()).toBeVisible();
  await page.goto("/ipl");
  await page.getByRole("button", { name: "Results", exact: true }).click();
  await expect(page.locator('main a[href^="/matches/cs-"]')).toHaveCount(74);
  await page.getByRole("button", { name: "Stats", exact: true }).click();
  await expect(page.getByText("Most runs")).toBeVisible();
  await page.goto("/matches/sim-mum-del");
  await expect(page.locator("h1")).toContainText("Mariners");
  await page.goto("/matches/demo");
  await expect(page.locator("h1")).toContainText("Hawks");
  await page.getByRole("tab", { name: "Squads" }).click();
  await expect(page.getByText("Simulated playing XIs")).toBeVisible();
  await page.getByRole("tab", { name: "Scorecard" }).click();
  await expect
    .poll(() => page.evaluate(async () => !!(await caches.match(location.pathname, { ignoreVary: true }))))
    .toBe(true);
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByText(/Offline mode.*saved/)).toBeVisible({ timeout: 15000 });
  await page.getByRole("tab", { name: "Scorecard" }).click();
  await expect(page.locator("main table").first()).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/Offline mode/)).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("visual checks across eight sizes in light and dark", async ({ page }) => {
  const failures: string[] = [];
  for (const path of ["/", "/matches/demo", "/ipl"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (path === "/") await expect(page.getByText(/Open match centre/)).toBeVisible();
    if (path === "/matches/demo") await expect(page.getByText(/deliveries$/).first()).toBeVisible();
    for (const theme of ["light", "dark"]) {
      if ((await page.locator("html.dark").count()) !== Number(theme === "dark"))
        await page.getByRole("button", { name: /Switch to/ }).click();
      for (const [width, height] of [
        [320, 800],
        [360, 800],
        [390, 844],
        [430, 932],
        [768, 1024],
        [1280, 800],
        [1440, 900],
        [1920, 1080],
      ]) {
        await page.setViewportSize({ width, height });
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (extra > 0) failures.push(path + " " + theme + " " + width + " overflow " + extra);
        if (width === 390 || width === 1440)
          await page.screenshot({
            path:
              "docs/screenshots/" +
              (path.split("/").pop() || "directory") +
              "-" +
              theme +
              "-" +
              width +
              ".png",
          });
      }
      const report = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      for (const v of report.violations)
        failures.push(path + " " + theme + " " + v.id + " " + v.nodes[0]?.html.slice(0, 160));
    }
  }
  expect(failures).toEqual([]);
});
