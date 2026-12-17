import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
for (const width of [1440, 768, 360])
  test("study flow " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const shot = async (name: string) => {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.screenshot({
        path: "../../docs/screens/" + name + "-" + width + ".png",
        animations: "disabled",
      });
    };
    const fit = async () =>
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    await page.goto("/");
    await page.getByRole("button", { name: "Knowledge" }).click();
    await expect(
      page.getByText("Link notes on nodes and edges."),
    ).toBeVisible();
    await fit();
    await shot("home");
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: "Assessment" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByText("Practice comparing two routes."),
    ).toBeVisible();
    await page.getByText("Enter Workspace").first().click();
    await expect(page.getByRole("status")).toContainText("Database connected");
    await fit();
    await shot("workspace");
    await expect(page.locator(".profile")).toHaveCSS(
      "transition-duration",
      "0s",
    );
    const launch = page
      .locator("nav:visible")
      .getByRole("button", { name: "Assistant" });
    await launch.click();
    await expect(page.getByLabel("Close assistant")).toBeFocused();
    await page.getByText("What makes a heuristic useful?").click();
    await expect(page.getByLabel("Draft question")).toHaveValue(/heuristic/);
    await fit();
    await shot("assistant");
    await page.keyboard.press("Escape");
    await expect(page.getByLabel("Close assistant")).toHaveCount(0);
    await expect(launch).toBeFocused();
    await page.getByLabel("Interface language").selectOption("hi");
    await page.reload();
    await expect(page.getByText("फिर से स्वागत है")).toBeVisible();
    await page.getByLabel("Interface language").selectOption("en");
    if (width < 900) {
      await page.getByText("More", { exact: true }).click();
      await page
        .getByRole("dialog")
        .getByText("Learn", { exact: true })
        .click();
    } else
      await page
        .getByRole("navigation")
        .getByText("Learn", { exact: true })
        .click();
    await page.getByText("Planning", { exact: true }).click();
    await expect(page.getByText(/borrow a library book/)).toBeVisible();
    for (const route of [
      "assistant",
      "live",
      "knowledge",
      "exam",
      "lab",
      "evaluation",
      "rooms",
      "settings",
    ]) {
      await page.goto("/" + route);
      await expect(page.locator("main")).toBeVisible();
      await fit();
    }
    await expect(
      page.evaluate(
        () => matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
    ).resolves.toBeTruthy();
  });
test("locales and full screen draft", async ({ page }) => {
  await page.goto("/settings");
  const language = page.getByLabel("Interface language").first();
  for (const code of ["hi", "kn", "bn", "hinglish", "en"]) {
    await language.selectOption(code);
    await page.reload();
    await expect(language).toHaveValue(code);
  }
  await page.getByRole("button", { name: "Assistant" }).click();
  await page.getByLabel("Draft question").fill("Sample question");
  await page.getByLabel("Conversation language").selectOption("kn");
  await expect(language).toHaveValue("en");
  await page.getByText("Full screen").click();
  await expect(page).toHaveURL(/\/assistant$/);
  await expect(page.getByLabel("Draft question")).toHaveValue(
    "Sample question",
  );
  await expect(page.getByLabel("Conversation language")).toHaveValue("kn");
  await expect(page.getByLabel("Send unavailable")).toBeDisabled();
});
test("outage and invalid route", async ({ page }) => {
  await page.route("**/system/status", (route) => route.abort());
  await page.goto("/exam");
  await expect(page.getByRole("status")).toContainText("API unavailable");
  await expect(page.getByText(/No scheduled exams/)).toBeVisible();
  await page.goto("/unknown");
  await expect(page.getByText("Page not found")).toBeVisible();
});
for (const route of ["/", "/workspace", "/assistant"])
  test("accessibility " + route, async ({ page }) => {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    ).toEqual([]);
  });
