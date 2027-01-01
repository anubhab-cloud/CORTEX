import { expect, test } from "@playwright/test";
for (const width of [390, 1440]) {
  test(
    "workspace brings real study actions and progress into focus at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 920 });
      await page.emulateMedia({
        colorScheme: width === 390 ? "dark" : "light",
        reducedMotion: "reduce",
      });
      let sparse = false;
      await page.route("**/api/v1/**", async (route) => {
        const path = new URL(route.request().url()).pathname.replace(
          /^.*\/api\/v1\//,
          "",
        );
        let json: unknown = {};
        if (path === "auth/me")
          json = { id: "fixture-student", role: "student" };
        else if (path === "profile")
          json = {
            name: "Taylor",
            locale: "en",
            language: "en",
            subjects: sparse ? [] : ["AI101", "CN101"],
            branch: "Computer Science",
            semester: 5,
            goal: "Revise search before the exam",
            minutes: 45,
            show_activity: !sparse,
            exams: sparse ? [] : ["2099-02-12"],
          };
        else if (path === "catalog")
          json = {
            courses: [],
            modules: [],
            subjects: [
              { id: "AI101", title: "Artificial Intelligence" },
              { id: "CN101", title: "Computer Networks" },
            ],
            resources: [
              { id: "r1", title: "FIFO queue recall", topic_id: "0201" },
            ],
            graph: {
              nodes: [
                {
                  id: "0201",
                  title: "Breadth-first search (BFS)",
                  subject_id: "AI101",
                },
                {
                  id: "0202",
                  title: "Depth-first search",
                  subject_id: "AI101",
                },
                {
                  id: "0301",
                  title: "TCP congestion control",
                  subject_id: "CN101",
                },
              ],
              edges: [],
            },
          };
        else if (path === "dashboard")
          json = sparse
            ? {
                progress: [],
                summary: { completed: 0, total: 0, percentage: 0 },
                activity: [],
                notes: [],
                bookmarks: [],
                last_topic: null,
              }
            : {
                progress: [
                  {
                    topic_id: "0201",
                    completed: true,
                    revision: true,
                    difficult: true,
                    accessed_at: "2026-12-01T00:00:00Z",
                  },
                  {
                    topic_id: "0202",
                    completed: false,
                    revision: false,
                    difficult: false,
                    accessed_at: null,
                  },
                  {
                    topic_id: "0301",
                    completed: false,
                    revision: false,
                    difficult: false,
                    accessed_at: "2026-12-02T00:00:00Z",
                  },
                ],
                summary: { completed: 1, total: 3, percentage: 33 },
                last_topic: "0201",
                bookmarks: ["r1"],
                notes: [],
                activity: [
                  {
                    topic_id: "0201",
                    kind: "Practice",
                    correct: true,
                    created_at: "2026-12-01T00:00:00Z",
                  },
                ],
              };
        else if (
          path === "conversations" ||
          path === "rooms" ||
          path === "cram/subjects"
        )
          json = [];
        else if (path === "ai/status") json = { state: "disabled" };
        await route.fulfill({ json });
      });
      await page.goto("/workspace");
      await expect(
        page.getByRole("heading", { name: "Welcome back, Taylor" }),
      ).toBeVisible();
      const resume = page.getByRole("link", { name: "Resume lesson" });
      await expect(resume).toHaveAttribute("href", "/learn?topic=0201");
      await expect(
        page.getByRole("progressbar", { name: "Course completion" }),
      ).toHaveAttribute("value", "1");
      await expect(
        page.getByRole("progressbar", { name: "Course completion" }),
      ).toHaveAttribute("max", "3");
      await expect(
        page.getByRole("link", { name: /Breadth-first search.*Difficult/ }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "FIFO queue recall" }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", {
          name: /Artificial Intelligence.*1 \/ 2 topics completed/,
        }),
      ).toHaveAttribute("href", "/learn?subject=AI101");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.screenshot({
        path: test.info().outputPath("workspace.png"),
        fullPage: true,
        animations: "disabled",
      });
      sparse = true;
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Welcome, Taylor" }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Start lesson" }),
      ).toHaveAttribute("href", "/learn");
      await expect(page.getByText("No upcoming exams.")).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Activity timeline" }),
      ).toHaveCount(0);
    },
  );
}
