import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test.beforeEach(async ({ page }) => {
  const post = (path: string, data: unknown) =>
    page.request.post("http://127.0.0.1:8000/api/v1/" + path, {
      headers: { "X-Cortex": "web" },
      data,
    });
  expect(
    (
      await post("auth/register", {
        email: randomUUID() + "@example.test",
        password: randomUUID(),
      })
    ).status(),
  ).toBe(201);
  expect(
    (
      await post("onboarding", {
        name: "Taylor",
        university: "Synthetic",
        branch: "Computing",
        degree: "BEng",
        semester: 4,
        subjects: ["AI101"],
        locale: "en",
        language: "en",
        minutes: 30,
        goal: "Review search",
        style: "Concepts first",
        exams: [],
        show_activity: true,
      })
    ).ok(),
  ).toBeTruthy();
});
test("Faculty fallback demo uses actual lab, planning and viva", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/demo");
  await expect(
    page.getByRole("heading", { name: "Faculty demonstration" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Open search laboratory" }).click();
  await page.getByLabel("Algorithm").selectOption("A*");
  await page.getByRole("button", { name: "Run A*", exact: true }).click();
  await expect(page.locator(".replay")).toContainText("cost 4");
  await page.goto("/exam");
  await page.getByRole("checkbox", { name: /breadth.first/i }).check();
  await page
    .getByLabel("Exam deadline")
    .fill(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  await page.getByLabel("Minutes per weekday").fill("60");
  await page.getByLabel("Minutes per weekend day").fill("60");
  await page.getByRole("button", { name: "Preview plan" }).click();
  await page.getByRole("button", { name: "Confirm and save" }).click();
  await expect(page.getByText(/Exam on .* blocks/)).toBeVisible();
  await page.getByRole("button", { name: "Start text viva" }).click();
  await page
    .getByRole("textbox", { name: /in your own words/ })
    .fill("Breadth-first search uses a queue.");
  await page.getByRole("button", { name: "Review response" }).click();
  await expect(
    page.getByText(
      /Reference cue present|Compare your wording with this reference cue/,
    ),
  ).toBeVisible();
  await page.goto("/evaluation");
  await page.getByRole("button", { name: "Run local evaluation" }).click();
  await expect(
    page.getByText("32 passed · 0 failed · 58 without a local run"),
  ).toBeVisible();
  if (process.env.PHASE8_SHOTS)
    await page.screenshot({
      path: "../../docs/screens/stage8/evaluation-1440.png",
      fullPage: true,
    });
});
for (const width of [360, 768, 1440])
  test("Faculty demo layout " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/demo");
    await expect(
      page.getByRole("heading", { name: "Faculty demonstration" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (process.env.PHASE8_SHOTS)
      await page.screenshot({
        path: "../../docs/screens/stage8/demo-" + width + ".png",
        fullPage: true,
      });
  });

test("Optional assistant statistics cannot block local evaluation", async ({
  page,
}) => {
  await page.route("**/api/v1/ai/usage", (route) => route.abort());
  await page.goto("/evaluation");
  await expect(
    page.getByRole("button", { name: "Run local evaluation" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Run local evaluation" }).click();
  await expect(
    page.getByText("32 passed · 0 failed · 58 without a local run"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Retry statistics" }),
  ).toBeVisible();
});
