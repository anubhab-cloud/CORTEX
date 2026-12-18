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
for (const width of [360, 768, 1440])
  test("Phase 5 exam " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/exam");
    await page.getByRole("checkbox", { name: /breadth.first/i }).check();
    await page
      .getByLabel("Exam deadline")
      .fill(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    await page.getByLabel("Minutes per weekday").fill("0");
    await page.getByLabel("Minutes per weekend day").fill("0");
    await page.getByRole("button", { name: "Preview plan" }).click();
    await expect(
      page.getByText("The required minutes exceed your availability."),
    ).toBeVisible();
    await page.getByLabel("Minutes per weekday").fill("50");
    await page.getByLabel("Minutes per weekend day").fill("50");
    await page.getByRole("button", { name: "Preview plan" }).click();
    await expect(page.getByText("No saved plans.")).toBeVisible();
    await page.getByRole("button", { name: "Confirm and save" }).click();
    await expect(page.getByText(/Exam on .* blocks/)).toBeVisible();
    await page.getByRole("button", { name: "Start quiz" }).click();
    await page.getByRole("radio").first().check();
    await page.getByRole("button", { name: "Submit answers" }).click();
    await expect(
      page.getByRole("heading", { name: /Score [01] of 1/ }),
    ).toBeVisible();
    if (width === 1440) {
      await page.getByRole("button", { name: "Start text viva" }).click();
      await page
        .getByRole("textbox", { name: /in your own words/ })
        .fill("It is a graph traversal.");
      await page.getByRole("button", { name: "Review response" }).click();
      await expect(
        page.getByRole("textbox", { name: /Try a concrete example/ }),
      ).toBeVisible();
      await page
        .getByRole("textbox", { name: /Try a concrete example/ })
        .fill("Expand the next level.");
      await page.getByRole("button", { name: "Review response" }).click();
      await expect(page.getByText(/Viva complete/)).toBeVisible();
      await page
        .getByRole("spinbutton", { name: /breadth.first.*block minutes/i })
        .fill("30");
      await page.getByRole("button", { name: "Preview plan" }).click();
      await expect(page.getByText(/1 new or moved blocks/)).toBeVisible();
      await page.getByRole("button", { name: "Confirm and save" }).click();
      await expect(page.getByText(/Exam on .* blocks/)).toHaveCount(2);
    }
    await page.reload();
    await expect(page.getByText(/Exam on .* blocks/).first()).toBeVisible();
    await expect(page.getByText(/^[01] of 1 correct$/)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (process.env.EXAM_SHOTS)
      await page.screenshot({
        path: "../../docs/screens/stage5/exam-" + width + ".png",
        fullPage: true,
      });
  });
