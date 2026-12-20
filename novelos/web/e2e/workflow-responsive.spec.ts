import { expect, test } from "@playwright/test";

// Public responsive baseline only. Authenticated manuscript QA is separate.
const scenarios = [
  { width: 360, height: 720, theme: "dark", language: "vi" },
  { width: 390, height: 844, theme: "light", language: "en" },
  { width: 768, height: 1024, theme: "dark", language: "en" },
  { width: 1024, height: 768, theme: "light", language: "vi" },
  { width: 1440, height: 900, theme: "dark", language: "vi" },
] as const;
for (const scenario of scenarios) {
  test("public responsive " + scenario.width + "px / " + scenario.theme + " / " + scenario.language, async ({ page }) => {
    await page.setViewportSize({ width: scenario.width, height: scenario.height });
    await page.context().addCookies([{ name: "novelos.ui.language", value: scenario.language, url: process.env.NOVELOS_E2E_BASE_URL || "http://127.0.0.1:5657" }]);
    await page.addInitScript((theme) => localStorage.setItem("novelos.theme", theme), scenario.theme);
    await page.goto("/support");
    await expect(page.locator("main").first()).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", scenario.theme);
    const metrics = await page.evaluate(() => ({
      client: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }));
    expect(metrics.client).toBe(scenario.width);
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.viewport + 1);
  });
}
