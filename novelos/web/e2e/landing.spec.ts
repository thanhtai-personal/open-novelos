import { expect, test } from "@playwright/test";

test("renders the public landing page", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/NovelOS/u);
  await expect(
    page.getByRole("heading", { name: /Bắt đầu với một ý tưởng/u }),
  ).toBeVisible();
  await expect(
    page.locator("#top").getByRole("button", { name: /Bắt đầu từ một ý tưởng/u }),
  ).toBeVisible();
});
