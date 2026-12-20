import { expect, test } from "@playwright/test";

test("publishes the NovelOS logo for installed app surfaces", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.locator('link[rel="apple-touch-icon"]'),
  ).toHaveAttribute("href", "/icons/novelos-mark.png");

  const manifestResponse = await page.request.get("/manifest.webmanifest");
  await expect(manifestResponse).toBeOK();

  const manifest = await manifestResponse.json();
  expect(manifest.icons).toEqual([
    {
      src: "/icons/novelos-mark.png",
      sizes: "1254x1254",
      type: "image/png",
      purpose: "any maskable",
    },
  ]);

  const iconResponse = await page.request.get(manifest.icons[0].src);
  await expect(iconResponse).toBeOK();
  expect(iconResponse.headers()["content-type"]).toContain("image/png");
});
