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
for (const width of [1440, 768, 360])
  test("Lab " + width, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 940 });
    const click = (name: string) =>
      page
        .getByRole("button", { name, exact: true })
        .first()
        .click({ timeout: 8000 });
    const shot = async (name: string) => {
      await expect(page.locator(".replay").first()).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.screenshot({
        path:
          (process.env.LAB_SHOTS
            ? "../../docs/screens/stage4/"
            : "../../test-results/") +
          name +
          "-" +
          width +
          ".png",
        fullPage: true,
      });
    };
    await page.goto("/lab/search");
    await expect(page.locator(".status")).toHaveCSS("pointer-events", "none");
    await page.getByLabel("Node ID").fill("Z");
    await click("Add node");
    await page.getByLabel("To", { exact: true }).selectOption("Z");
    await click("Add edge");
    await click("Run BFS");
    await click("Play");
    await click("Pause");
    await click("Next");
    await click("Back");
    await expect(page.getByText(/^Frontier ·/)).toBeVisible();
    await page.getByLabel("Algorithm").selectOption("A*");
    await click("Run A*");
    await click("End");
    await shot("search");
    const download = page.waitForEvent("download");
    await click("Export JSON");
    await page
      .locator("input[type=file]")
      .setInputFiles(await (await download).path());
    await click("Run & save");
    await page.getByRole("link", { name: "History", exact: true }).click();
    await click("Weighted routes · search");
    await click("End");
    await expect(page.getByText(/cost 4 ·/)).toBeVisible();
    await click("Edit inputs");
    await expect(page.getByLabel("Project", {exact:true})).toHaveValue("Weighted routes");
    await click("Run A*");
    await expect(page.locator(".replay")).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await click("Delete");
    await expect(page.getByText("No saved experiments here.")).toBeVisible();
    for (const [route, name] of [
      ["compare", "compare"],
      ["logic", "logic"],
      ["inference", "forward"],
      ["agents", "agents"],
    ]) {
      await page.goto("/lab/" + route);
      if (name === "forward")
        await page
          .getByRole("textbox", { name: "facts", exact: true })
          .fill("Completed(Anu,BFS)");
      if (name === "agents") await page.getByLabel("Grid size").selectOption("2");
      await click("Run " + name);
      await click("End");
      await shot(name);
      if (name === "forward")
        await expect(page.getByText("entailed", { exact: true })).toBeVisible();
    }
    if (width === 1440) {
      await page.goto("/assistant");
      await page.getByLabel("Draft question").fill("Show A* step by step");
      await click("Send question");
      await page.getByText("Open in laboratory").click({ timeout: 8000 });
      await expect(page.locator(".replay")).toContainText("cost 4");
    }
  });
