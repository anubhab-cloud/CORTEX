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

test("public exam demo checks all concepts, reports actual score and resets", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  // No backend session, account or generated response is needed for these checks.
  await page.goto("/demo/exam");
  await page.getByRole("button", { name: "Show sample paper question" }).click();
  await expect(page.getByRole("heading", { name: "Sample paper" })).toBeFocused();
  await page.getByRole("button", { name: "Try recall practice" }).click();
  await expect(page.getByRole("heading", { name: "Recall practice" })).toBeFocused();
  const field = page.getByRole("textbox", { name: /BFS stores nodes/ });
  await field.fill("FIFO queue.");
  await page.getByRole("button", { name: "Check answer" }).click();
  await page.getByRole("button", { name: "D", exact: true }).click();
  await page.getByRole("button", { name: "When all edges have equal positive cost" }).click();
  const feedback = page.getByRole("status");
  await expect(feedback).toContainText("2 correct out of 3 checked. All three checked.");
  await expect(feedback).toContainText("C was already in the FIFO queue");
  await page.getByRole("button", { name: "C", exact: true }).click();
  await expect(feedback).toContainText("3 correct out of 3 checked.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Restart demo" }).click();
  await expect(page.getByRole("heading", { name: "Try last-day exam prep" })).toBeFocused();
  await expect(page.getByRole("textbox", { name: /BFS stores nodes/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Show sample paper question" }).click();
  await page.getByRole("button", { name: "Try recall practice" }).click();
  await expect(field).toHaveValue("");
  await expect(feedback).toContainText("Complete a check to receive feedback.");
});

test("faculty walkthrough distinguishes public and signed-in demonstrations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Faculty walkthrough" }).click();
  await expect(page).toHaveURL(/\/demo$/, { timeout: 15000 });
  await expect(page.getByRole("heading", { name: "Faculty demonstration" })).toBeVisible();
  await expect(page.getByText("Account required", { exact: true })).toHaveCount(8);
  await page.getByRole("link", { name: "Try public exam prep" }).click();
  await expect(page).toHaveURL(/\/demo\/exam$/, { timeout: 15000 });
  await expect(page.getByRole("heading", { name: "Try last-day exam prep" })).toBeVisible();
});
