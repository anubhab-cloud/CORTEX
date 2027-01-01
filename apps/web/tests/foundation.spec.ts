import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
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
  test("study flow " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const shot = async (name: string) => {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.screenshot({
        path: "../../test-results/" + name + "-" + width + ".png",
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
    await expect(page.locator(".shell .status[role=status]")).toContainText("Database connected");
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
    await expect(page.getByLabel("Interface language")).toHaveValue("hi");
    await page.reload();
    await expect(page.getByLabel("Interface language")).toHaveValue("hi");
    await page.getByLabel("Interface language").selectOption("en");
    await expect(page.getByLabel("Interface language")).toHaveValue("en");
    if (width < 900) {
      await page.getByText("More", { exact: true }).click();
      await page
        .getByRole("dialog")
        .getByText("Learn", { exact: true })
        .click();
    } else
      await page
        .getByRole("navigation", {name:"Workspace navigation"})
        .getByRole("link", {name:"Learn",exact:true})
        .click();
    await page
      .locator("summary")
      .filter({ hasText: "Classical Planning" })
      .click();
    await page
      .getByRole("link", { name: "Classical planning", exact: true })
      .click();
    await expect(page.getByText(/obtain a card/)).toBeVisible();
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
      await expect(page.locator("main h1, main h2").first()).toBeVisible();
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
    await expect(language).toHaveValue(code);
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
  await expect(page.getByLabel("Send question")).toBeEnabled();
  const canDictate = await page.evaluate(() => Boolean((window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition || (window as Window & { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition));
  if (canDictate) await expect(page.getByLabel("Dictate question").first()).toBeEnabled();
  else await expect(page.getByLabel("Microphone unavailable").first()).toBeDisabled();
  await expect(page.locator(".contextLine")).toContainText("Local search");
});
test("outage and invalid route", async ({ page }) => {
  await page.route("**/system/status", (route) => route.abort());
  await page.goto("/exam");
  await expect(page.locator(".status")).toContainText("API unavailable");
  await expect(page.getByText(/No upcoming exams/)).toBeVisible();
  await page.goto("/unknown");
  await expect(page.getByText("Page not found")).toBeVisible();
});
for (const route of ["/", "/workspace", "/assistant"])
  test("accessibility " + route, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("h1,h2").first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    ).toEqual([]);
  });

test("field desk: preview, rail and message composer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Assessment", exact: true }).click();
  await page
    .getByRole("button", { name: "Breadth-first search", exact: true })
    .click();
  await expect(page.getByText(/Correct — BFS expands/)).toBeVisible();
  await page.screenshot({
    path: "../../test-results/field-desk-landing.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByText("Enter Workspace").first().click();
  await expect(page.locator(".shell .status[role=status]")).toContainText("Database connected");
  await expect(
    page
      .getByRole("navigation", { name: "Workspace navigation" })
      .getByRole("button", { name: "Assistant" }),
  ).toBeInViewport();
  await page.screenshot({
    path: "../../test-results/field-desk-workspace.png",
    animations: "disabled",
  });
  const shell = page.locator(".shell");
  const rail = page.getByRole("navigation", { name: "Workspace navigation" });
  const mainWidth = () => page.locator("#study-main").evaluate((node) => node.clientWidth);
  await page.mouse.move(900, 220);
  await expect(shell).toHaveAttribute("data-rail", "collapsed");
  const collapsedWidth = await mainWidth();
  await rail.hover({position:{x:32,y:100}});
  await expect(shell).toHaveAttribute("data-rail", "expanded");
  await expect.poll(mainWidth).toBeLessThan(collapsedWidth - 100);
  await expect(rail.getByText("Learn", {exact:true})).toBeVisible();
  await page.mouse.move(900, 220);
  await expect(shell).toHaveAttribute("data-rail", "collapsed");
  await expect.poll(mainWidth).toBe(collapsedWidth);
  await page.getByRole("button",{name:"Open account menu"}).focus();
  await page.keyboard.press("Tab");
  await expect(rail.getByRole("link", { name: "Workspace", exact: true })).toBeFocused();
  await expect(shell).toHaveAttribute("data-rail", "expanded");
  await page.keyboard.press("Shift+Tab");
  await expect(shell).toHaveAttribute("data-rail", "collapsed");
  const pin = page.getByRole("button", {name:"Expand sidebar"});
  await pin.click();
  await expect(shell).toHaveAttribute("data-rail-pinned", "true");
  await expect(shell).toHaveAttribute("data-rail", "expanded");
  await page.mouse.move(900, 220);
  await expect(shell).toHaveAttribute("data-rail", "expanded");
  await page.getByRole("button", {name:"Collapse sidebar"}).click();
  await expect(shell).toHaveAttribute("data-rail-pinned", "false");
  await expect(shell).toHaveAttribute("data-rail", "collapsed");
  await expect(rail.getByRole("link", {name:"Learn",exact:true})).toBeVisible();
  await page.goto("/assistant");
  const draft = page.getByRole("textbox", { name: "Draft question" });
  const before = await draft.evaluate((element) => element.clientHeight);
  await draft.fill(
    "A first line\nSecond line\nThird line\nFourth line\nFifth line",
  );
  await expect
    .poll(() => draft.evaluate((element) => element.clientHeight))
    .toBeGreaterThan(before);
  await draft.press("Shift+Enter");
  await expect(draft).toHaveValue(/Fifth line\n$/);
  await expect(page.getByLabel("Send question")).toBeEnabled();
  await draft.fill("Explain breadth-first search with an example.");
  await page.screenshot({
    path: "../../test-results/field-desk-composer.png",
    animations: "disabled",
  });
});

for (const route of ["/", "/workspace", "/assistant"])
  test("Field Desk dark accessibility " + route, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(route);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("h1,h2").first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    ).toEqual([]);
    await page.screenshot({
      path:
        "../../test-results/field-desk-dark-" +
        (route === "/" ? "landing" : route.slice(1)) +
        ".png",
      animations: "disabled",
    });
  });
