import { expect, test } from "@playwright/test";

test("public exam demo supplies feedback without an account", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.getByRole("link", { name: "Try Exam Prep" }).click();
  await page.getByRole("button", { name: "Show sample paper question" }).click();
  await page.getByRole("button", { name: "Try recall practice" }).click();
  const field = page.getByRole("textbox", { name: /BFS stores nodes/ });
  await field.fill("stack");
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByRole("status")).toContainText("The missing term is queue");
  await field.fill("queue");
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByRole("status")).toContainText("Correct");
});
