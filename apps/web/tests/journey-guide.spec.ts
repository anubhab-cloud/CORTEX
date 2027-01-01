import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";

test.setTimeout(120000);

for (const width of [360, 1440]) {
  test(`visitor guide is scoped and accessible at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 850 });
    const protectedRequests: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/v1/")) protectedRequests.push(r.url());
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Open journey guide" }).click();
    const panel = page.getByRole("region", { name: "Chat with Lowkey" });
    await expect(panel).toContainText("Public guidance only");
    expect(await panel.evaluate((node) => getComputedStyle(node).padding)).toBe("0px");
    await panel.screenshot({path: `/tmp/cortex-compact-guide-open-${width}.png`, animations: "disabled"});
    await panel.getByRole("button", { name: "What is CORTEX?" }).click();
    await expect(panel).toContainText("academic workspace");
    await expect(panel.locator(".guide-input-visual, .guide-scope, .guide-note, .nova-sculpture")).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "What is CORTEX?" })).toHaveCount(0);
    await expect(panel.getByLabel("Send guide question")).toBeDisabled();
    await panel
      .getByLabel("Ask Lowkey")
      .fill("Tell me my exam progress and grades");
    await expect(panel.getByLabel("Send guide question")).toBeEnabled();
    await panel.getByRole("button", { name: "Send guide question" }).click();
    await expect(panel).toContainText("cannot access your profile");
    await expect(panel.getByLabel("Ask Lowkey")).toBeVisible();
    await expect(panel.getByLabel("Send guide question")).toBeInViewport();
    expect(await panel.locator(".guide-log").evaluate((node) => node.clientHeight)).toBeGreaterThan(100);
    const bounds = await panel.boundingBox();
    expect(bounds?.x).toBeGreaterThanOrEqual(0);
    expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(width);
    await expect(
      panel.getByRole("link", { name: "Sign in or create account" }),
    ).toHaveAttribute("href", "/workspace");
    await expect(
      panel.getByRole("link", { name: "Open Study assistant" }),
    ).toHaveCount(0);
    expect(protectedRequests).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    expect(
      (await new AxeBuilder({ page }).include(".journey-guide").analyze())
        .violations,
    ).toEqual([]);
    await page.screenshot({
      path: `/tmp/cortex-journey-guide-${width}.png`,
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Open journey guide" }),
    ).toBeFocused();
  });
}
test("compact guide works in dark mode with a short mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 560 });
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await page.getByRole("button", { name: /Open journey guide/ }).click();
  const panel = page.getByRole("region", { name: "Chat with Lowkey" });
  await expect(panel.locator("canvas, img, .guide-input-visual")).toHaveCount(0);
  await expect(panel.getByLabel("Ask Lowkey")).toBeInViewport();
  await expect(panel.getByLabel("Send guide question")).toBeInViewport();
  await panel.getByLabel("Ask Lowkey").fill("Try a demo");
  await panel.getByLabel("Send guide question").click();
  await expect(panel.getByRole("link", { name: "Open exam demo" })).toBeVisible();
  expect((await new AxeBuilder({ page }).include(".journey-guide").analyze()).violations).toEqual([]);
  await panel.screenshot({path: "/tmp/cortex-compact-guide-dark.png", animations: "disabled"});
  await panel.getByRole("button", {name: "Close journey guide"}).click();
  await expect(page.getByRole("button", {name: /Open journey guide/})).toBeFocused();
});
test("guide follows registration, onboarding and signed-in workspace", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  const open = () =>
    page.getByRole("button", { name: "Open journey guide" }).click();
  const panel = page.getByRole("region", { name: "Chat with Lowkey" });
  await page.goto("/workspace");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .waitFor();
  await open();
  await expect(panel).toContainText("Account help");
  await expect(panel).toContainText("Setup guidance only");
  await page.getByRole("button", { name: "Close journey guide" }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await open();
  await expect(panel).toContainText("registered email and password");
  await page.getByRole("button", { name: "Close journey guide" }).click();
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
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
  await page.reload();
  await page.getByLabel("Display name").waitFor();
  await open();
  await expect(panel).toContainText("Setup · Step 1 of 4");
  await expect(panel).toContainText("display name");
  await page.getByRole("button", { name: "Close journey guide" }).click();
  await page.getByLabel("Display name").fill("Nova tester");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await open();
  await expect(panel).toContainText("Setup · Step 2 of 4");
  await expect(panel).toContainText("academic details");
  expect(
    (
      await post("onboarding", {
        name: "Nova tester",
        university: "Synthetic",
        branch: "Computing",
        degree: "BEng",
        semester: 5,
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
  await page.goto("/workspace");
  await open();
  await panel.getByRole("button", { name: "Workspace help" }).click();
  await panel.getByRole("button", { name: "How do I track progress?" }).click();
  await expect(panel).toContainText("You've completed 0 of");
  await page.goto("/lab");
  await open();
  await panel.getByRole("button", { name: "Workspace help" }).click();
  await expect(panel).toContainText("AI laboratory");
  await expect(panel).toContainText("Select an algorithm");
  await panel.getByRole("button", { name: "Explain an algorithm" }).click();
  await expect(
    panel.getByRole("link", { name: "Open Study assistant" }),
  ).toHaveAttribute("href", "/assistant");
  await page.goto("/exam");
  await open();
  await panel.getByRole("button", { name: "Workspace help" }).click();
  await expect(panel).toContainText("Exam prep");
  await expect(panel).toContainText("revision plan");
  await page.goto("/");
  await open();
  await expect(panel).toContainText("Public guidance only");
  await expect(panel).not.toContainText("Nova tester");
});

test("voice glyph design reflects unavailable provider without fake recording", async ({
  page,
}) => {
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
        name: "Voice tester",
        university: "Synthetic",
        branch: "Computing",
        degree: "BEng",
        semester: 5,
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
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/live");
  const mound = page.locator(".voice-mound:not(.browser-voice-panel)");
  await expect(mound).toContainText("Voice unavailable");
  const browserPanel = page.getByRole("region", { name: "Browser dictation" });
  await expect(browserPanel.getByLabel("Browser voice draft")).toBeVisible();
  await expect(page.locator(".live-provider")).not.toHaveAttribute("open", "");
  await page.getByText("Realtime voice conversation", { exact: true }).click();
  await expect(mound).toContainText("Two-way voice is not configured");
  await expect(mound).toHaveAttribute("data-listening", "false");
  await expect(
    page.getByRole("button", { name: "Start voice" }),
  ).toBeDisabled();
  await expect(page.getByLabel("Microphone level")).toHaveCount(0);
  expect(
    (await new AxeBuilder({ page }).include(".voice-mound").analyze())
      .violations,
  ).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await mound.screenshot({ path: "/tmp/cortex-voice-mound.png" });
});

test("account mode preserves email but never reveals password by default", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 650 });
  await page.goto("/workspace");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .waitFor();
  await page.getByLabel("Email", { exact: true }).fill("visitor@example.test");
  const field = page.getByLabel("Password", { exact: true });
  await field.fill("unique-example-credentials");
  await expect(field).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show typed characters" }).click();
  await expect(field).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(
    "visitor@example.test",
  );
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "type",
    "password",
  );
  await page.getByRole("button", { name: /Open journey guide/ }).click();
  const panel = page.getByRole("region", { name: "Chat with Lowkey" });
  await panel
    .getByRole("button", { name: "How do I recover my account?" })
    .click();
  await expect(panel).toContainText("Select Reset password");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});
