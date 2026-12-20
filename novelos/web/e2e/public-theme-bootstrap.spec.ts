import { expect, test } from "@playwright/test";

for (const theme of ["light", "dark"] as const) {
  test(`applies the saved ${theme} theme before the public page first paints`, async ({
    page,
  }) => {
    await page.addInitScript((savedTheme) => {
      localStorage.setItem("novelos.theme", savedTheme);
      const trackedWindow = window as typeof window & {
        __novelosThemeAtFirstPaint?: string | null;
      };
      trackedWindow.__novelosThemeAtFirstPaint = null;

      new PerformanceObserver((list) => {
        if (
          list
            .getEntries()
            .some((entry) => entry.name === "first-contentful-paint")
        ) {
          trackedWindow.__novelosThemeAtFirstPaint =
            document.documentElement.getAttribute("data-theme");
        }
      }).observe({ type: "paint", buffered: true });
    }, theme);

    await page.goto("/support");
    await expect(page.locator("main")).toHaveCSS(
      "background-color",
      theme === "light" ? "rgb(243, 239, 229)" : "rgb(10, 15, 20)",
    );

    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (
              window as typeof window & {
                __novelosThemeAtFirstPaint?: string | null;
              }
            ).__novelosThemeAtFirstPaint,
        ),
      )
      .toBe(theme);
  });
}

test("uses the system theme before first paint when no theme is saved", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(() => {
    localStorage.removeItem("novelos.theme");
    const trackedWindow = window as typeof window & {
      __novelosThemeAtFirstPaint?: string | null;
    };
    trackedWindow.__novelosThemeAtFirstPaint = null;

    new PerformanceObserver((list) => {
      if (
        list
          .getEntries()
          .some((entry) => entry.name === "first-contentful-paint")
      ) {
        trackedWindow.__novelosThemeAtFirstPaint =
          document.documentElement.getAttribute("data-theme");
      }
    }).observe({ type: "paint", buffered: true });
  });

  await page.goto("/support");
  await expect(page.locator("main")).toHaveCSS(
    "background-color",
    "rgb(243, 239, 229)",
  );

  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as typeof window & {
              __novelosThemeAtFirstPaint?: string | null;
            }
          ).__novelosThemeAtFirstPaint,
      ),
    )
    .toBe("light");
});
