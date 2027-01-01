import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

const api = process.env.CORTEX_TEST_API_URL ?? "http://127.0.0.1:8000/api/v1";

test("general tutoring is visible and explicitly opt-in after a missing course source", async ({ page }) => {
  const post = (path: string, data: unknown) => page.request.post(api + path, { headers: { "X-Cortex": "web" }, data });
  expect((await post("/auth/register", { email: randomUUID() + "@example.test", password: randomUUID() })).status()).toBe(201);
  expect((await post("/onboarding", { name: "Taylor", university: "Synthetic", branch: "Computing", degree: "BEng", semester: 4, subjects: ["AI101"], locale: "en", language: "en", minutes: 30, goal: "Review search", style: "Concepts first", exams: [], show_activity: true })).ok()).toBeTruthy();
  await page.route("**/ai/status", async route => {
    const actual = await route.fetch();
    await route.fulfill({ response: actual, json: { ...await actual.json(), general_ai_ready: true } });
  });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/assistant");
  const selector = page.getByRole("group", { name: "Study assistant answer mode" });
  await expect(selector.getByRole("button", { name: "Course + general AI", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/By sending, you allow this question only to go to Groq/)).toBeVisible();
  // Sending in the visibly disclosed default mode is the question-level consent.
  const draftField = page.getByRole("textbox", { name: "Draft question" });
  await draftField.fill("Explain hash tables.");
  await page.route("**/chat/stream", route => route.fulfill({ status: 503, json: { detail: "Synthetic provider failure" } }), { times: 1 });
  const defaultRequest = page.waitForRequest(r => r.url().endsWith("/chat/stream") && r.method() === "POST");
  await page.getByRole("button", { name: "Send question" }).click();
  expect((await defaultRequest).postDataJSON()).toMatchObject({question: "Explain hash tables.", general_ai: true, use_ai: false, page: "assistant"});
  await expect(page.getByRole("alert").filter({ hasText: "AI provider unavailable" })).toBeVisible();
  await expect(draftField).toHaveValue("Explain hash tables.");
  // Course-only remains a deliberate option and never invokes general AI.
  await selector.getByRole("button", { name: "Course sources", exact: true }).click();
  await expect(selector.getByRole("button", { name: "Course sources", exact: true })).toHaveAttribute("aria-pressed", "true");
  const question = "Explain the three laws of thermodynamics.";
  const draft = page.getByRole("textbox", { name: "Draft question" });
  await draft.fill(question);
  const local = page.waitForRequest(r => r.url().endsWith("/chat/stream") && r.method() === "POST");
  await page.getByRole("button", { name: "Send question" }).click();
  expect((await local).postDataJSON().general_ai).not.toBe(true);
  const retry = page.getByRole("button", { name: /Ask general AI instead/ });
  await expect(retry).toBeVisible({ timeout: 15000 });
  await retry.click();
  await expect(draft).toHaveValue(question);
  await expect(selector.getByRole("button", { name: "Course + general AI", exact: true })).toHaveAttribute("aria-pressed", "true");
  // Inspect the explicit opt-in request without sending synthetic input to a real provider.
  await page.route("**/chat/stream", route => route.fulfill({ status: 503, json: { detail: "Test provider unavailable" } }), { times: 1 });
  const general = page.waitForRequest(r => r.url().endsWith("/chat/stream") && r.method() === "POST");
  await page.getByRole("button", { name: "Send question" }).click();
  expect((await general).postDataJSON()).toMatchObject({ question, general_ai: true, use_ai: false, subject: null, personal_subject_id: null });
  await expect(page.getByRole("alert").filter({ hasText: "AI provider unavailable" })).toBeVisible();
  await expect(draft).toHaveValue(question);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("one-question consent works and transient history failure preserves the answer", async ({ page }) => {
  const post = (path: string, data: unknown) => page.request.post(api + path, { headers: { "X-Cortex": "web" }, data });
  expect((await post("/auth/register", { email: randomUUID() + "@example.test", password: randomUUID() })).status()).toBe(201);
  expect((await post("/onboarding", { name: "Taylor", university: "Synthetic", branch: "Computing", degree: "BEng", semester: 4, subjects: ["AI101"], locale: "en", language: "en", minutes: 30, goal: "Review search", style: "Concepts first", exams: [], show_activity: true })).ok()).toBeTruthy();
  await page.route("**/ai/status", async route => {
    const actual = await route.fetch();
    await route.fulfill({ response: actual, json: { ...await actual.json(), general_ai_ready: true } });
  });
  await page.goto("/assistant");
  const studyMode = page.getByRole("group", { name: "Study assistant answer mode" });
  await expect(studyMode.getByRole("button", { name: "Course + general AI", exact: true })).toHaveAttribute("aria-pressed", "true");
  await studyMode.getByRole("button", { name: "Course sources", exact: true }).click();
  const draft = page.getByRole("textbox", { name: "Draft question" });
  const send = page.getByRole("button", { name: "Send question" });
  await draft.fill("Hello");
  await send.click();
  await expect(page.getByText(/Hi! I'm your study assistant/)).toBeVisible({ timeout: 20000 });
  await draft.fill("What is a binary search tree?");
  await send.click();
  const retry = page.getByRole("button", { name: "Send this question to Groq" });
  await expect(retry).toBeVisible({ timeout: 20000 });
  await draft.fill("Keep my new draft");
  await page.route("**/chat/stream", async route => {
    const ask = route.request().postDataJSON();
    expect(ask).toMatchObject({ question: "What is a binary search tree?", general_ai: true, use_ai: false });
    // Simulate this particular provider response failure, no external call.
    await route.fulfill({ status: 503, json: { detail: "Synthetic unavailable response" } });
  }, { times: 1 });
  await retry.click();
  await expect(page.getByRole("alert").filter({ hasText: "AI provider unavailable" })).toBeVisible();
  await expect(draft).toHaveValue("Keep my new draft");
  await expect(page.getByRole("group", { name: "Study assistant answer mode" }).getByRole("button", { name: "Course sources", exact: true })).toHaveAttribute("aria-pressed", "true");

  // Real backend serves a grounded response and commits the run, but its GET
  // history is deliberately interrupted once at the browser boundary.
  await page.route("**/conversations/*?offset=0", route => route.fulfill({ status: 503, json: { detail: "Synthetic history unavailable" } }), { times: 1 });
  await draft.fill("Explain BFS");
  await send.click();
  await expect(page.getByRole("button", { name: "Reload conversation" })).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/Breadth-first search \(BFS\) · Key term|Breadth-first search \(BFS\) · Definition/).last()).toBeVisible();
  await page.getByRole("button", { name: "Reload conversation" }).click();
  await expect(page.getByRole("button", { name: "Reload conversation" })).toHaveCount(0);
  await expect(page.getByText("Breadth-first search (BFS)", { exact: false }).last()).toBeVisible();
});
