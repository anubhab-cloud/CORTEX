import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("Private exam subject and print layout on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto("/exam");
  await page.getByLabel("Subject name").fill("Synthetic data structures");
  await page.getByLabel("Syllabus topics, one per line").fill("Queues\nStacks");
  await page.getByRole("button", { name: "Create private subject" }).click();
  const sheet = page.locator("#personal-revision-sheet");
  await expect(sheet.getByRole("heading")).toHaveText(
    "Synthetic data structures revision sheet",
  );
  await expect(sheet.getByText("Untested syllabus topics")).toBeVisible();
  await page.reload();
  await page
    .getByRole("combobox", { name: "Private subject", exact: true })
    .selectOption({ label: "Synthetic data structures" });
  await expect(sheet.getByRole("heading")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await page.emulateMedia({ media: "print" });
  await expect(sheet.getByRole("heading")).toBeVisible();
  await expect(
    sheet.getByRole("button", { name: "Print revision sheet" }),
  ).toBeHidden();
});

test.beforeEach(async ({ page }) => {
  const post = (path: string, data: unknown) =>
    page.request.post(
      (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000/api/v1") +
        "/" +
        path,
      {
        headers: { "X-Cortex": "web" },
        data,
      },
    );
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
    if (width === 360) {
      const header = page.getByRole("banner");
      const light = await header.evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      );
      await header.getByRole("button", { name: "Switch to dark mode" }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      expect(
        await header.evaluate(
          (element) => getComputedStyle(element).backgroundColor,
        ),
      ).not.toBe(light);
    }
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

test("Timed mock exam saves answers and resumes on reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/exam");
  await page.getByRole("checkbox", { name: /breadth.first/i }).check();
  await page.getByLabel("Quiz format").selectOption("5");
  await page.getByRole("button", { name: "Start mock exam" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(page.getByLabel("Quiz format")).toBeHidden();
  await page.getByRole("radio").first().click();
  await expect(page.getByRole("radio").first()).toBeChecked();
  await expect(page.getByText(/1 of 1 answers saved/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(page.getByRole("radio").first()).toBeChecked();
  await expect(page.getByLabel("Quiz format")).toBeHidden();
  await expect(page.getByText(/1 of 1 answers saved/)).toBeVisible();
  if (process.env.EXAM_SHOTS) {
    await page
      .getByRole("timer")
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.screenshot({ path: "/tmp/CORTEX-timed-mock-exam.png" });
  }
  await page.getByRole("button", { name: "Finish exam" }).click();
  await expect(
    page.getByRole("heading", { name: /Score [01] of 1/ }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^[01] of 1 correct$/)).toBeVisible();
  await expect(page.getByRole("timer")).toBeHidden();
  await expect(page.getByLabel("Quiz format")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("A failed unfinished exam lookup can be retried without starting another exam", async ({page}) => {
  const pattern = "**/api/v1/quizzes/active";
  await page.route(pattern, (route) => route.abort());
  await page.goto("/exam");
  await expect(page.getByRole("button", {name:"Retry exam check"})).toBeVisible();
  await page.getByRole("checkbox", { name: /breadth.first/i }).check();
  await expect(page.getByRole("button", {name:"Start quiz", exact:true})).toBeDisabled();
  await page.unroute(pattern);
  await page.getByRole("button", {name:"Retry exam check"}).click();
  await expect(page.getByRole("button", {name:"Start quiz", exact:true})).toBeEnabled();
});
