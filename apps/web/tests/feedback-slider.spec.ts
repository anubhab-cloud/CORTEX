import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

const api = process.env.CORTEX_TEST_API_URL ?? "http://127.0.0.1:8000/api/v1";
for (const width of [390, 1280]) {
  test(
    "answer feedback persists, clears, and recovers from a failed save at " +
      width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 860 });
      await page.emulateMedia({
        reducedMotion: "reduce",
        colorScheme: width === 390 ? "dark" : "light",
      });
      const post = (path: string, data: unknown) =>
        page.request.post(api + path, { headers: { "X-Cortex": "web" }, data });
      expect(
        (
          await post("/auth/register", {
            email: randomUUID() + "@example.test",
            password: randomUUID(),
          })
        ).status(),
      ).toBe(201);
      expect(
        (
          await post("/onboarding", {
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
      const { id } = await (
        await post("/conversations", { title: "Practice feedback" })
      ).json();
      expect(
        (
          await post("/chat", {
            conversation_id: id,
            question: "Explain BFS",
            topic: "0201",
          })
        ).ok(),
      ).toBeTruthy();
      const open = async () => {
        await page.goto("/assistant");
        await page.getByText("Conversation history").click();
        await page.getByRole("button", { name: "Practice feedback" }).click();
      };
      await open();
      const feedback = page.getByRole("group", {
        name: "How useful was this answer?",
      });
      const radio = (name: string) =>
        feedback.getByRole("radio", { name, exact: true });
      await expect(radio("Unrated")).toBeChecked();
      const compactPanel = (await feedback.boundingBox())!;
      expect(compactPanel.width).toBeGreaterThanOrEqual(188);
      expect(compactPanel.width).toBeLessThanOrEqual(192);
      expect(compactPanel.height).toBeGreaterThanOrEqual(188);
      expect(compactPanel.height).toBeLessThanOrEqual(192);
      const touchTarget = (await radio("Unrated").boundingBox())!;
      expect(touchTarget.width).toBeGreaterThanOrEqual(44);
      expect(touchTarget.height).toBeGreaterThanOrEqual(44);
      await radio("Unrated").focus();
      await page.keyboard.press("ArrowRight");
      await expect(feedback.getByRole("status")).toHaveText("Rating saved.");
      await open();
      await expect(radio("Helpful")).toBeChecked();
      await feedback.screenshot({
        path: test.info().outputPath("saved-rating.png"),
        animations: "disabled",
      });
      await page.route("**/ai/feedback", (route) => route.abort(), {
        times: 1,
      });
      await radio("Not helpful").click();
      await expect(feedback.getByRole("status")).toHaveText(/Couldn’t save/);
      await expect(radio("Helpful")).toBeChecked();
      await radio("Not helpful").click();
      await expect(feedback.getByRole("status")).toHaveText("Rating saved.");
      await radio("Unrated").click();
      await expect(feedback.getByRole("status")).toHaveText("Rating cleared.");
      await expect(radio("Unrated")).toBeChecked();
      const messages = (
        await (await page.request.get(api + "/conversations/" + id)).json()
      ).messages;
      expect(messages.at(-1).feedback).toBeNull();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    },
  );
}

test("public landing demo morphs the original faces with pointer drag and never posts feedback", async ({
  page,
}) => {
  let writes = 0;
  await page.route("**/ai/feedback", async (route) => {
    writes++;
    await route.abort();
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const section = page.getByRole("region", { name: "Try answer feedback" });
  const feedback = section.getByRole("group", {
    name: "How useful was this answer?",
  });
  await feedback.scrollIntoViewIfNeeded();
  const panel = (await feedback.boundingBox())!;
  const centered = (await feedback
    .locator(".answer-rating__stack")
    .boundingBox())!;
  expect(centered.x + centered.width / 2).toBeCloseTo(
    panel.x + panel.width / 2,
    0,
  );
  expect(centered.x + centered.width).toBeLessThanOrEqual(
    panel.x + panel.width,
  );
  await expect(
    feedback.getByRole("radio", { name: "Not helpful" }),
  ).toBeChecked();
  await feedback.screenshot({
    path: test.info().outputPath("demo-bad.png"),
    animations: "disabled",
  });
  const track = feedback.locator(".answer-rating__drag");
  const box = (await track.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
    steps: 6,
  });
  await page.mouse.up();
  await expect(feedback.getByRole("radio", { name: "Unrated" })).toBeChecked();
  await feedback.screenshot({
    path: test.info().outputPath("demo-neutral.png"),
    animations: "disabled",
  });
  await feedback.getByRole("radio", { name: "Helpful", exact: true }).click();
  await expect(
    feedback.getByRole("radio", { name: "Helpful", exact: true }),
  ).toBeChecked();
  await feedback.screenshot({
    path: test.info().outputPath("demo-good.png"),
    animations: "disabled",
  });
  expect(writes).toBe(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("feedback preview matches the original full-width 700px canvas and centered stack", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const section = page.getByRole("region", { name: "Try answer feedback" });
  const feedback = section.getByRole("group", {
    name: "How useful was this answer?",
  });
  await feedback.scrollIntoViewIfNeeded();
  const canvas = (await feedback.boundingBox())!;
  const viewport = await page.evaluate(
    () => document.documentElement.clientWidth,
  );
  expect(canvas.x).toBeCloseTo(0, 0);
  expect(canvas.width).toBeCloseTo(viewport, 0);
  expect(canvas.height).toBeGreaterThanOrEqual(700);
  const stack = (await feedback
    .locator(".answer-rating__stack")
    .boundingBox())!;
  expect(stack.width).toBeCloseTo(400, 0);
  expect(stack.x + stack.width / 2).toBeCloseTo(canvas.x + canvas.width / 2, 0);
  await expect(feedback).toHaveCSS("background-color", "rgb(252, 115, 89)");
  await expect(
    feedback.locator(".answer-rating__eyes > div").first(),
  ).toHaveCSS("width", "56px");
  await expect(
    feedback.locator(".answer-rating__slides > span").first(),
  ).toHaveCSS("font-size", "72px");
  await expect(
    feedback.locator(".answer-rating__slides > span").first(),
  ).toHaveCSS("color", "rgb(139, 26, 9)");
  await feedback.screenshot({
    path: test.info().outputPath("demo-fullwidth-bad.png"),
    animations: "disabled",
  });
});

for (const theme of ["light", "dark"] as const) {
  test(`feedback color contrast for all three ratings in ${theme} mode`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 860 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.goto("/");
    const preview = page.getByRole("region", { name: "Try answer feedback" });
    await preview.scrollIntoViewIfNeeded();
    for (const [name, color] of [
      ["Not helpful", "rgb(252, 115, 89)"],
      ["Unrated", "rgb(223, 163, 66)"],
      ["Helpful", "rgb(159, 190, 89)"],
    ] as const) {
      const radio = preview.getByRole("radio", { name, exact: true });
      if (!(await radio.isChecked())) await radio.click();
      await expect(radio).toBeChecked();
      await expect(preview.locator(".expressive-rating")).toHaveCSS(
        "background-color",
        color,
      );
      const result = await new AxeBuilder({ page })
        .include("#feedback-preview")
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(
        result.violations.map((v) => [
          v.id,
          v.nodes.map((n) => n.failureSummary),
        ]),
      ).toEqual([]);
    }
  });
}
