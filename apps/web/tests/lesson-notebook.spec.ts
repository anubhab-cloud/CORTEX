import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const nodes = [
  {
    id: "0101",
    title: "Agent architecture",
    module_id: "01",
    subject_id: "AI101",
  },
  { id: "0102", title: "PEAS", module_id: "01", subject_id: "AI101" },
];
const profile = {
  name: "Taylor Student",
  university: "Synthetic",
  degree: "BEng",
  branch: "Computing",
  semester: 4,
  subjects: ["AI101"],
  locale: "en",
  language: "en",
  minutes: 30,
  goal: "Review search",
  style: "Concepts first",
  exams: [],
  show_activity: true,
};
const lesson = {
  definition: "An agent acts in an environment through actuators.",
  example: "A robot reads a sensor and chooses its next action.",
  term: "Policy",
  diagram: ["Sensor", "Policy", "Actuator"],
  question: "Which component acts?",
  choices: ["Sensor", "Actuator"],
};
for (const width of [390, 1440]) {
  test(
    "lesson notebook retains learning and note actions at " + width,
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({
        colorScheme: width === 390 ? "dark" : "light",
        reducedMotion: "reduce",
      });
      let completed = false,
        attempts = 0,
        bookmark = false,
        difficult = false,
        revision = false;
      let note: { id: string; topic_id: string; body: string } | undefined;
      const writes: string[] = [];
      await page.route("**/api/v1/**", async (route) => {
        const path = new URL(route.request().url()).pathname.replace(
          /^.*\/api\/v1\//,
          "",
        );
        const method = route.request().method();
        if (method !== "GET" && method !== "OPTIONS")
          writes.push(method + " " + path);
        let json: unknown = {};
        if (path === "auth/me")
          json = {
            id: "lesson-fixture-student",
            role: "student",
            email: "taylor@example.test",
          };
        else if (path === "profile") json = profile;
        else if (path === "catalog")
          json = {
            courses: [],
            modules: [
              { id: "01", title: "Intelligent Agents", subject_id: "AI101" },
            ],
            subjects: [{ id: "AI101", title: "Artificial Intelligence" }],
            resources: [
              {
                id: "r0101",
                topic_id: "0101",
                title: "Policy · recall card",
                body: "Recall the role of a policy.",
              },
            ],
            graph: { nodes, edges: [{ source: "0101", target: "0102" }] },
          };
        else if (path === "dashboard")
          json = {
            progress: nodes.map((n) => ({
              topic_id: n.id,
              completed: n.id === "0101" && completed,
              status:
                n.id === "0101" && completed ? "Completed" : "Not started",
              difficult: n.id === "0101" && difficult,
              revision: n.id === "0101" && revision,
              attempts: n.id === "0101" ? attempts : 0,
              accessed_at: null,
            })),
            summary: {
              completed: completed ? 1 : 0,
              total: 2,
              percentage: completed ? 50 : 0,
            },
            notes: note ? [note] : [],
            bookmarks: bookmark ? ["r0101"] : [],
            last_topic: null,
            activity: [],
          };
        else if (/^topics\/010[12]$/.test(path)) json = lesson;
        else if (path === "topics/0101/practice") {
          attempts++;
          json = { correct: route.request().postDataJSON().choice === 1 };
        } else if (path === "topics/0101/notes") {
          note = {
            id: "note-fixture",
            topic_id: "0101",
            body: route.request().postDataJSON().body,
          };
          json = note;
        } else if (path === "progress/0101") {
          completed = route.request().postDataJSON().completed;
        } else if (path === "revision/0101") {
          revision = method === "PUT";
          difficult =
            method === "PUT" && route.request().postDataJSON().difficult;
        } else if (path === "bookmarks/r0101") bookmark = method === "PUT";
        else if (["cram/subjects", "conversations", "rooms"].includes(path))
          json = [];
        else if (path === "ai/status") json = { state: "disabled" };
        await route.fulfill({ json });
      });
      await page.goto("/learn?topic=0101");
      const board = page.locator(".lesson-board");
      const main = page.locator(".shell .desk > main");
      await expect(
        board.getByRole("heading", { name: "Agent architecture", exact: true }),
      ).toBeVisible();
      await expect(main).toHaveCSS("background-color", "rgb(37, 54, 47)");
      await expect(main).toHaveCSS("background-image", "none");
      await expect(board.locator(".lesson-notebook")).toHaveCSS(
        "background-color",
        "rgb(243, 246, 237)",
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const scan = await new AxeBuilder({ page })
        .include(".lesson-board")
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();
      expect(scan.violations).toEqual([]);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: info.outputPath("lesson-notebook.png"),
        fullPage: true,
        animations: "disabled",
      });
      await board
        .getByRole("button", { name: "Actuator", exact: true })
        .click();
      await expect(board.getByText("Correct.", { exact: true })).toBeVisible();
      await board
        .getByRole("button", { name: "Bookmark", exact: true })
        .click();
      await expect(
        board.getByRole("button", { name: "Remove bookmark", exact: true }),
      ).toBeVisible();
      await board.getByRole("button", { name: "Mark difficult" }).click();
      await expect(
        board.getByRole("button", { name: "Finish revision" }),
      ).toBeVisible();
      await board
        .getByRole("textbox", { name: "Personal note" })
        .fill("Remember sensor and actuator.");
      await board.getByRole("button", { name: "Save note" }).click();
      await expect(board.getByText("Saved", { exact: true })).toBeVisible();
      await board.getByRole("button", { name: "Mark complete" }).click();
      await expect(
        board.getByRole("button", { name: "Reopen topic" }),
      ).toBeVisible();
      await page.reload();
      await expect(
        board.getByRole("textbox", { name: "Personal note" }),
      ).toHaveValue("Remember sensor and actuator.");
      await expect(
        board.getByRole("button", { name: "Remove bookmark", exact: true }),
      ).toBeVisible();
      await expect(
        board.getByRole("button", { name: "Reopen topic" }),
      ).toBeVisible();
      expect(writes).toContain("POST topics/0101/practice");
      expect(writes).toContain("POST topics/0101/notes");
      expect(writes).toContain("PUT progress/0101");
      await board.getByRole("link", { name: "Next topic →" }).click();
      await expect(
        board.getByRole("heading", { name: "PEAS", exact: true }),
      ).toBeVisible();
    },
  );
}
