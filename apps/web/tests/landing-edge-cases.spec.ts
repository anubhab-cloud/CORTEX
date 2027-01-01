import { expect, test } from "@playwright/test";

test("mobile navigation supports keyboard, outside click and section focus", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 710 });
  await page.goto("/");
  // Skip link gives keyboard users direct access to the page content.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#landing-main")).toBeFocused();

  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await menu.click();
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("link", { name: "Platform" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await page.locator(".intro > p").click();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.click();
  await nav.getByRole("link", { name: "How It Works" }).click();
  await expect(page.locator("#how")).toBeFocused();
  await expect(page).toHaveURL(/#how$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("all public lab examples provide real feedback and preserve their progress", async ({ page }) => {
  await page.goto("/");
  const lab = page.locator("#lab");
  await lab.getByRole("button", { name: "Next step" }).click();
  await expect(lab.getByText("Step 2 / 5")).toBeVisible();
  await lab.getByRole("button", { name: "Logic", exact: true }).click();
  await lab.getByRole("button", { name: "Robotics may not need a notebook." }).click();
  await expect(lab.getByRole("status")).toContainText("Try again.");
  await lab.getByRole("button", { name: "Robotics requires a notebook." }).click();
  await expect(lab.getByRole("status")).toContainText("Correct.");
  await lab.getByRole("button", { name: "Planning", exact: true }).click();
  await lab.getByRole("button", { name: "Lesson → practice → 10-minute buffer" }).click();
  await expect(lab.getByRole("status")).toContainText("Correct.");
  await page.getByRole("link", { name: "Try a search example" }).click();
  await expect(lab.getByText("Step 2 / 5")).toBeVisible();
  await lab.getByRole("button", { name: "Logic", exact: true }).click();
  await expect(lab.getByRole("status")).toContainText("Correct.");
  await lab.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(lab.getByRole("status")).toBeEmpty();
  await expect(page.locator("footer").getByRole("link", { name: "AI study assistant" })).toHaveAttribute("href", "/assistant");
});

test("the lesson trace opens Search from another lab without scaling its icon", async ({page}) => {
  await page.emulateMedia({reducedMotion: "no-preference"});
  await page.goto("/");
  const lab = page.locator("#lab");
  await lab.getByRole("button", {name: "Logic", exact: true}).click();
  const trace = page.locator(".lesson-trace");
  await expect(trace.locator("span svg")).toHaveCSS("width", "15px");
  await trace.focus();
  await page.keyboard.press("Enter");
  await expect(lab).toBeFocused();
  await expect(lab.getByRole("button", {name: "Search", exact: true})).toHaveAttribute("aria-pressed", "true");
});
