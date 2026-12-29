import { expect, test } from "@playwright/test";

for (const width of [360, 768, 1440]) {
  test(
    "appearance follows the system and persists an override at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: "dark" });
      await page.goto("/");
      const html = page.locator("html");
      await expect(html).toHaveAttribute("data-theme", "dark");
      const landing = page.locator(".landing");
      const dark = await landing.evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      );
      await page
        .getByRole("button", { name: "Switch to light mode" })
        .press("Enter");
      await expect(html).toHaveAttribute("data-theme", "light");
      expect(
        await landing.evaluate(
          (element) => getComputedStyle(element).backgroundColor,
        ),
      ).not.toBe(dark);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.reload();
      await expect(html).toHaveAttribute("data-theme", "light");
      await page.getByRole("link", { name: "Try Exam Prep" }).click();
      await expect(html).toHaveAttribute("data-theme", "light");
      await page.getByRole("button", { name: "Switch to dark mode" }).click();
      await expect(html).toHaveAttribute("data-theme", "dark");
    },
  );
}
