import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("guest guide answers product questions without accessing student data", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  const requests: string[] = [];
  await page.route("**/api/v1/**", async (route) => {
    requests.push(route.request().url());
    await route.abort();
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Open journey guide/ }).click();
  const panel = page.getByRole("region", { name: "Chat with Lowkey" });
  async function ask(text: string) {
    await panel.getByLabel("Ask Lowkey").fill(text);
    await panel.getByRole("button", { name: "Send guide question" }).click();
  }
  await ask("Can I use CORTEX for past papers?");
  await expect(panel).toContainText("prioritised revision plan");
  await ask("How do I join a study room?");
  await expect(panel).toContainText("invitation-only tables");
  await ask("Tell me my exam progress");
  await expect(panel).toContainText("cannot access your profile");
  await ask("Explain BFS in detail");
  await expect(panel).not.toContainText("carry that exact question");
  await expect(
    panel.getByRole("link", { name: "Open Study assistant" }),
  ).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("signed-in Lowkey navigation and course-question handoff preserve editable draft and require Send", async ({
  page,
}) => {
  const writes: string[] = [];
  let signedIn = true;
  await page.setViewportSize({ width: 390, height: 850 });
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      /^.*\/api\/v1\//,
      "",
    );
    if (route.request().method() === "POST" && /chat/.test(path))
      writes.push(path);
    if (path === "auth/me" && !signedIn) {
      await route.fulfill({ status: 401, json: {} });
      return;
    }
    let json: unknown = {};
    if (path === "auth/me")
      json = { id: "lowkey-fixture-student", role: "student" };
    else if (path === "profile")
      json = {
        name: "Taylor",
        locale: "en",
        language: "en",
        subjects: ["AI101"],
        branch: "CSE",
        semester: 5,
        minutes: 30,
        goal: "Review BFS",
        exams: [],
        show_activity: false,
      };
    else if (path === "catalog")
      json = {
        courses: [],
        modules: [],
        subjects: [{ id: "AI101", title: "Artificial Intelligence" }],
        resources: [],
        graph: {
          nodes: [
            { id: "0201", title: "Breadth-first search", subject_id: "AI101" },
          ],
          edges: [],
        },
      };
    else if (path === "dashboard")
      json = {
        progress: [
          {
            topic_id: "0201",
            completed: false,
            revision: false,
            difficult: false,
            accessed_at: null,
          },
        ],
        summary: { completed: 0, total: 1, percentage: 0 },
        last_topic: null,
        notes: [],
        bookmarks: [],
        activity: [],
      };
    else if (
      path === "conversations" ||
      path === "cram/subjects" ||
      path === "rooms"
    )
      json = [];
    else if (path === "ai/status") json = { state: "disabled" };
    await route.fulfill({ json });
  });
  await page.goto("/workspace");
  const open = () =>
    page.getByRole("button", { name: /Open journey guide/ }).click();
  await open();
  const panel = page.getByRole("region", { name: "Chat with Lowkey" });
  await panel.getByRole("button", { name: "Workspace help" }).click();
  async function ask(text: string) {
    await panel.getByLabel("Ask Lowkey").fill(text);
    await panel.getByRole("button", { name: "Send guide question" }).click();
  }
  await ask("How do I upload handwritten notes?");
  await expect(panel).toContainText("Scan handwritten notes");
  await expect(
    panel.getByRole("link", { name: "Open notes and exam tools" }),
  ).toHaveAttribute("href", "/exam");
  await ask("BFS कहाँ कैसे करता है");
  await expect(panel).toContainText("frontier and result");
  await expect(panel.getByRole("link", { name: "Open search laboratory" })).toHaveAttribute("href", "/lab");
  await ask("How do I print my answer?");
  await expect(panel).toContainText("handwriting font");
  await expect(panel.getByRole("link", { name: "Open revision and print tools" })).toHaveAttribute("href", "/exam#last-day");
  await ask("How do I join a study room?");
  await expect(panel).toContainText("invitation ticket");
  await expect(panel.getByRole("link", { name: "Open study rooms" })).toHaveAttribute("href", "/rooms");
  await ask("Where should I start?");
  await expect(panel).toContainText("your next incomplete course topic");
  await expect(
    panel.getByRole("link", { name: "Open next lesson" }),
  ).toHaveAttribute("href", "/learn?topic=0201");
  await ask("api key: gsk_fixtureexample12345678");
  await expect(panel).toContainText("Private credentials omitted");
  await expect(panel).not.toContainText("gsk_fixtureexample12345678");
  const question = "What is the difference between BFS and DFS?";
  await ask(question);
  await expect(panel).toContainText("carry that exact question");
  const handoff = panel.getByRole("link", { name: "Open Study assistant" });
  await expect(handoff).toHaveAttribute("href", "/assistant");
  expect(writes).toEqual([]);
  await handoff.click();
  await expect(page).toHaveURL(/\/assistant$/);
  const draft = page.getByRole("textbox", { name: "Draft question" });
  await expect(draft).toHaveValue(question);
  await expect(
    page.getByRole("button", { name: "Send question" }),
  ).toBeEnabled();
  expect(writes).toEqual([]);
  // The next question may not overwrite an existing unsent draft silently.
  await page.getByRole("link", { name: "Workspace", exact: true }).click();
  await open();
  await panel.getByRole("button", { name: "Workspace help" }).click();
  await ask("Explain Dijkstra");
  page.once("dialog", (dialog) => dialog.dismiss());
  await panel.getByRole("link", { name: "Open Study assistant" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(panel).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await panel.getByRole("link", { name: "Open Study assistant" }).click();
  await expect(draft).toHaveValue("Explain Dijkstra");
  expect(writes).toEqual([]);
  signedIn = false;
  await page.goto("/workspace");
  await expect(
    page.getByRole("button", { name: "Create account", exact: true }),
  ).toBeVisible();
  await open();
  await expect(panel).not.toContainText("Explain Dijkstra");
});

for (const width of [390, 1280]) {
  test(`signed-in Lowkey answers locally inside floating panel at ${width}px`, async ({
    page,
  }) => {
    const api =
      process.env.CORTEX_TEST_API_URL ?? "http://127.0.0.1:8000/api/v1";
    const post = (path: string, data: unknown) =>
      page.request.post(api + path, {
        headers: { "X-Cortex": "web" },
        data,
      });
    const unique = randomUUID();
    expect(
      (
        await post("/auth/register", {
          email: unique + "@example.test",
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
    await page.goto("/workspace");
    const launch = page.getByRole("button", { name: /Open journey guide/ });
    await launch.click();
    const panel = page.getByRole("region", { name: "Chat with Lowkey" });
    const askMode = panel.getByRole("button", { name: "Ask & learn" });
    const workspaceMode = panel.getByRole("button", { name: "Workspace help" });
    await expect(askMode).toHaveAttribute("aria-pressed", "false");
    await expect(workspaceMode).toHaveAttribute("aria-pressed", "false");
    await expect(panel.getByRole("textbox", { name: "Draft question" })).toHaveCount(0);
    await expect(panel.getByLabel("Ask Lowkey")).toHaveCount(0);
    const chooserBox = await panel.boundingBox();
    expect(chooserBox).not.toBeNull();
    expect(chooserBox!.height).toBeLessThan(160);
    expect(chooserBox!.width).toBeLessThanOrEqual(330);
    await askMode.click();
    await expect(askMode).toHaveAttribute("aria-pressed", "true");
    const draft = panel.getByRole("textbox", { name: "Draft question" });
    await draft.fill("Explain BFS");
    await panel
      .getByRole("button", { name: "Course sources", exact: true })
      .click();
    const request = page.waitForRequest(
      (r) => r.url().endsWith("/chat/stream") && r.method() === "POST",
    );
    await panel.getByRole("button", { name: "Send question" }).click();
    expect((await request).postDataJSON()).toMatchObject({
      question: "Explain BFS",
      page: "assistant",
      general_ai: false,
      use_ai: false,
    });
    await expect(panel.locator("article.response").last()).toContainText(
      /Breadth-first search \(BFS\)/,
      { timeout: 20000 },
    );
    await expect(page).toHaveURL(/\/workspace$/);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    // The same embedded assistant must honor its explicit response-language
    // selection even when the question is a local, quota-free greeting.
    await panel.getByLabel("Conversation language preference").selectOption("hi");
    await draft.fill("Hello");
    await panel.getByRole("button", { name: "Send question" }).click();
    await expect(panel.locator("article.response").last()).toContainText(
      "अध्ययन सहायक",
      { timeout: 20000 },
    );
    await panel.getByLabel("Conversation language preference").selectOption("en");
    await draft.fill("My unsent follow-up question");
    await panel.getByRole("button", { name: "Close journey guide" }).click();
    await launch.click();
    await expect(askMode).toHaveAttribute("aria-pressed", "false");
    await expect(panel.getByLabel("Draft question")).toHaveCount(0);
    await askMode.click();
    await expect(draft).toHaveValue("My unsent follow-up question");
    await expect(
      panel.getByRole("button", { name: "Send question" }),
    ).toBeEnabled();
    await panel.getByRole("button", { name: "Workspace help" }).click();
    await panel
      .getByLabel("Ask Lowkey")
      .fill("How do I upload handwritten notes?");
    await panel.getByRole("button", { name: "Send guide question" }).click();
    await expect(panel).toContainText("Scan handwritten notes");
    await panel.getByRole("button", { name: "Ask & learn" }).click();
    await expect(draft).toHaveValue("My unsent follow-up question");
    await expect(
      panel.getByText(/Breadth-first search \(BFS\)/).last(),
    ).toBeVisible();
    await panel
      .getByRole("link", { name: "Open full Study assistant" })
      .click();
    await expect(page).toHaveURL(/\/assistant$/);
    await expect(
      page.getByRole("textbox", { name: "Draft question" }),
    ).toHaveValue("My unsent follow-up question");
    await expect(
      page.getByText(/Breadth-first search \(BFS\)/).last(),
    ).toBeVisible();
    await expect(page.locator(".journey-guide")).toHaveCount(0);
  });
}
