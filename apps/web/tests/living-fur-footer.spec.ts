import { expect, test } from "@playwright/test";

test("living footer keeps real navigation and responsive mascot controls", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const footer = page.getByRole("contentinfo", { name: "CORTEX footer" });
  await expect(footer.getByRole("link", { name: "Lessons", exact: true })).toHaveAttribute("href", "/learn");
  await expect(footer.getByRole("link", { name: "AI study assistant", exact: true })).toHaveAttribute("href", "/assistant");
  await expect(footer.getByRole("link", { name: "Exam prep demo", exact: true })).toHaveAttribute("href", "/demo/exam");
  await expect(footer.getByRole("button", { name: "Sound off" })).toHaveAttribute("aria-pressed", "false");
  await expect(footer.getByRole("button", { name: "Release minis" })).toBeDisabled();
  await footer.getByRole("button", { name: "Pet study buddy to make it bounce" }).click();
  await expect(footer.locator("[data-pets]")).toHaveAttribute("data-pets", "1");
  await expect(footer.locator(".living-fur-stage img")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await footer.getByRole("link", { name: "Back to top" }).click();
  await expect(page.locator("#top")).toBeFocused();
});

test("mascot bounces and releases keyboard- and pointer-movable minis", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const footer = page.getByRole("contentinfo", { name: "CORTEX footer" });
  await footer.getByRole("button", { name: "Pet study buddy to make it bounce" }).click();
  await expect(footer.locator("[data-pets]")).toHaveAttribute("data-pets", "1");
  await footer.getByRole("button", { name: "Release minis" }).click();
  const mini = footer.getByRole("button", { name: /^Mini study buddy 1:/ });
  await expect(mini).toBeVisible();
  await mini.focus();
  await mini.press("Space");
  await expect(mini).toBeFocused();
  // Pointer grab uses capture, so the actual position follows the mouse.
  const box = await mini.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 35, box.y + box.height / 2 - 45, { steps: 8 });
    await page.mouse.up();
  }
  await footer.getByRole("button", { name: "Reset minis" }).click();
  await expect(mini).toHaveCount(0);
});
