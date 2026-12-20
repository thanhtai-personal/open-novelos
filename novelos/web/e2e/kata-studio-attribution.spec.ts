import { expect, test } from "@playwright/test";

for (const pathname of ["/", "/rules"]) {
  test(`shows the KATA Studio product attribution on ${pathname}`, async ({ page }) => {
    await page.goto(pathname);

    const attribution = page.locator(".novelos-product-attribution");
    await expect(attribution).toContainText(/NovelOS là một sản phẩm của/u);
    await expect(attribution.getByText("KATA Studio", { exact: true })).toBeVisible();
  });
}

for (const theme of ["dark", "light"] as const) {
  test(`uses the matching KATA Studio marks in ${theme} mode`, async ({ page }) => {
    await page.goto("/");
    await page.locator("html").evaluate((element, nextTheme) => {
      element.dataset.theme = nextTheme;
    }, theme);

    const attribution = page.locator(".novelos-product-attribution");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(attribution).toHaveCSS(
      "color",
      theme === "dark" ? "rgb(181, 190, 184)" : "rgb(82, 96, 87)",
    );
    const marks = attribution.locator(".novelos-product-attribution__mark");
    await expect(marks).toHaveCount(2);
    await expect(
      marks.first(),
    ).toHaveCSS("background-image", new RegExp(`kata-mark-${theme}\\.png`, "u"));
  });
}
