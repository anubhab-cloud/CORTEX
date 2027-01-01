import { expect, test } from "@playwright/test";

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
  async function ask(text: string) {
    await panel.getByLabel("Ask Lowkey").fill(text);
    await panel.getByRole("button", { name: "Send guide question" }).click();
  }
  await ask("How do I upload handwritten notes?");
  await expect(panel).toContainText("Scan handwritten notes");
  await expect(
    panel.getByRole("link", { name: "Open notes and exam tools" }),
  ).toHaveAttribute("href", "/exam");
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
