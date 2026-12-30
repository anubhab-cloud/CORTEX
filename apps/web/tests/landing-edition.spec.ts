import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const width of [360, 768, 1440]) {
  for (const theme of ["light", "dark"] as const) {
    test(`landing edition 02 ${width} ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Turn course notes into exam practice.");
      const nova = page.getByRole("button", { name: /Open journey guide/ });
      await expect(nova).toBeVisible();
      const [launcher, preview] = await Promise.all([nova.boundingBox(), page.locator(".hero-product").boundingBox()]);
      expect(launcher && preview && (
        launcher.x + launcher.width <= preview.x ||
        launcher.y + launcher.height <= preview.y
      )).toBe(true);
      await expect(page.locator("header .brand-fold")).toBeVisible();
      const menu = page.getByRole("button", { name: "Menu", exact: true });
      const nav = page.getByRole("navigation", { name: "Main navigation" });
      if (width < 980) {
        await expect(menu).toBeVisible();
        await menu.click();
        await expect(nav.getByRole("link", { name: "Platform" })).toBeVisible();
        await nav.getByRole("link", { name: "Platform" }).focus();
        await page.keyboard.press("Escape");
        await expect(menu).toBeFocused();
        await menu.click();
        await nav.getByRole("link", { name: "How It Works" }).click();
        await expect(page).toHaveURL(/#how$/);
        await expect(menu).toHaveAttribute("aria-expanded", "false");
      } else {
        await expect(nav.getByRole("link", { name: "Platform" })).toBeVisible();
      }
      await page.getByRole("button", { name: "Knowledge", exact: true }).click();
      await expect(page.getByText("Link notes on nodes and edges.")).toBeVisible();
      await page.getByRole("button", { name: "Assessment", exact: true }).click();
      await page.getByRole("button", { name: "Breadth-first search", exact: true }).click();
      await expect(page.getByText(/Correct — BFS expands/)).toBeVisible();
      await expect(page.locator("#platform .pillars a")).toHaveCount(5);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const collisions = await page.locator("#platform .pillars a").evaluateAll((rows) =>
        rows.filter((row) => {
          const cells = Array.from(row.children);
          return cells.some((cell, index) => {
            const a = cell.getBoundingClientRect();
            return cell.scrollWidth > cell.clientWidth + 1 || cells.slice(index + 1).some((other) => {
              const b = other.getBoundingClientRect();
              return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
            });
          });
        }).map((row) => row.querySelector("h3")?.textContent)
      );
      expect(collisions).toEqual([]);
      await expect(page.getByRole("link", { name: "Try a search example" })).toHaveAttribute("href", "#lab");
      const next = page.getByRole("button", { name: "Next step" });
      for (let step = 0; step < 4; step++) await next.click();
      await expect(page.getByText(/Found D. The shortest path by edge count/)).toBeVisible();
      await expect(next).toBeDisabled();
      await page.getByRole("button", { name: "Reset search example" }).click();
      await expect(page.getByText(/Start at A. The frontier/)).toBeVisible();
      await expect(page.getByRole("link", { name: "Get Started" })).toHaveAttribute("href", "/workspace");
      await expect(page.getByRole("link", { name: "Try Exam Prep" })).toHaveAttribute("href", "/demo/exam");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      expect(scan.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
      if (width !== 768) await page.screenshot({
        path: `../../test-results/landing-edition-${width}-${theme}.png`,
        fullPage: true, animations: "disabled"
      });
    });
  }
}
