import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";

const api = process.env.CORTEX_TEST_API_URL ?? "http://127.0.0.1:8000/api/v1";

for (const width of [390, 1440]) {
  test(`evaluation and room boards retain real actions at ${width}px`, async ({
    page,
  }) => {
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
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({
      reducedMotion: "reduce",
      colorScheme: width === 390 ? "dark" : "light",
    });
    for (const [route, selector] of [
      ["/evaluation", ".evaluation-board"],
      ["/rooms", ".rooms-studio"],
    ]) {
      await page.goto(route);
      const board = page.locator(selector);
      await expect(board).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const canvas = page.locator("main").filter({ has: board });
      await expect(canvas).toHaveCSS("background-color", "rgb(37, 54, 47)");
      await expect(canvas).toHaveCSS("background-image", "none");
      if (route === "/evaluation") {
        await page
          .getByRole("button", { name: "Run local evaluation" })
          .click();
        await expect(
          page.getByRole("group", { name: "Case results" }),
        ).toContainText("32 passed");
        await expect(
          page.getByRole("button", { name: "Export case results" }),
        ).toBeEnabled();
        await expect(
          page.getByRole("heading", { name: /60 of 60/ }),
        ).toBeVisible();
      } else {
        await expect(
          page.getByRole("button", { name: "Create room", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Join private room" }),
        ).toBeVisible();
        await expect(board.locator(".rooms-footnote")).toBeEmpty();
      }
      const scan = await new AxeBuilder({ page })
        .include(selector)
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(
        scan.violations.map((v) => [
          v.id,
          v.nodes.map((n) => n.failureSummary),
        ]),
      ).toEqual([]);
      await board.screenshot({
        path: test.info().outputPath(route.slice(1) + "-board.png"),
        animations: "disabled",
      });
    }
  });
}
