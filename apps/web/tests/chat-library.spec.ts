import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("assistant PDF action opens the real private notes library without losing the draft", async ({ page }) => {
  const post = (path: string, data: unknown) =>
    page.request.post("http://127.0.0.1:8000/api/v1/" + path, {
      headers: { "X-Cortex": "web" },
      data,
    });
  expect((await post("auth/register", { email: randomUUID() + "@example.test", password: randomUUID() })).status()).toBe(201);
  expect((await post("onboarding", {
    name: "Taylor", university: "Synthetic", branch: "Computing",
    degree: "BEng", semester: 4, subjects: ["AI101"],
    locale: "en", language: "en", minutes: 30, goal: "Review search",
    style: "Concepts first", exams: [], show_activity: true,
  })).ok()).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 860 });
  await page.goto("/assistant");
  const draft = page.getByLabel("Draft question");
  await draft.fill("Explain breadth-first search");
  await expect(page.getByRole("link", { name: "private subject", exact: true })).toHaveAttribute("href", "/exam");
  await page.getByRole("link", { name: "Open private notes library" }).click();
  await expect(page).toHaveURL(/\/live#documents$/);
  const library = page.locator("#documents");
  await expect(library.getByRole("heading",{name:"Private notes library"})).toBeVisible();
  await expect(library.getByLabel("PDF file")).toBeVisible();
  await expect(library.getByRole("button", {name:"Upload PDF"})).toBeDisabled();
  await page.goBack();
  await expect(page).toHaveURL(/\/assistant$/);
  await expect(draft).toHaveValue("Explain breadth-first search");
});
