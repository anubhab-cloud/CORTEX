import { expect, test } from "@playwright/test";
import { paper } from "./pdf-fixture";

test("One-night workspace handles a partial batch, faculty evidence, answers, and printing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  const subject = {
    id: "night",
    title: "Operating systems",
    syllabus: "Deadlock\nPaging",
  };
  let nextId = 0;
  let answerQuestion = "";
  let answerMode = "";
  let rankingBody: Record<string, unknown> = {};
  let largePdfText = "";
  const docs: { id: string; name: string }[] = [];
  const sources: {
    document_id: string;
    kind: string;
    paper_year: number | null;
    name: string;
  }[] = [];
  const citation = {
    document_id: "document-1",
    name: "Paper 2025.pdf",
    page: 2,
    paper_year: 2025,
    marks: 10,
    excerpt: "10. Explain the four necessary conditions for deadlock.",
  };
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.split("/api/v1/")[1];
    const method = route.request().method();
    if (method === "OPTIONS") {
      await route.fulfill({
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": new URL(page.url()).origin,
          "Access-Control-Allow-Credentials": "true",
          "Access-Control-Allow-Headers": "*",
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        },
      });
      return;
    }
    let json: unknown = {};
    let status = 200;
    if (path === "auth/me")
      json = {
        id: "fixture-night",
        email: "night@example.test",
        role: "student",
      };
    else if (path === "profile")
      json = {
        name: "Night tester",
        semester: 5,
        exams: [],
        minutes: 60,
        language: "en",
        locale: "en",
        subjects: [],
      };
    else if (path === "catalog") json = { graph: { nodes: [], edges: [] } };
    else if (path === "dashboard")
      json = { progress: [], summary: { completed: 0, total: 0 } };
    else if (path === "system/status")
      json = { application: "healthy", database: "connected", ai: "disabled" };
    else if (path === "quizzes/active") json = null;
    else if (
      [
        "plans",
        "quizzes/attempts",
        "analytics/learning",
        "cram/subjects/night/evidence",
      ].includes(path)
    )
      json = [];
    else if (path === "cram/subjects") json = [subject];
    else if (path === "documents" && method === "GET") json = docs;
    else if (path === "documents" || path === "documents/text") {
      const name =
        url.searchParams.get("name") || route.request().postDataJSON()?.name;
      if (name === "Paper 2025.pdf") {
        expect(path).toBe("documents/text");
        largePdfText = route.request().postDataJSON().text;
      }
      if (name === "Scan.pdf") {
        status = 422;
        json = { message: "Scan contains no selectable text." };
      } else {
        const doc = { id: "document-" + ++nextId, name };
        docs.push(doc);
        json = doc;
        status = 201;
      }
    } else if (path === "cram/subjects/night/sources" && method === "POST") {
      const body = route.request().postDataJSON();
      sources.push({
        ...body,
        name: docs.find((doc) => doc.id === body.document_id)?.name || "Source",
      });
      await route.fulfill({ status: 204 });
      return;
    } else if (path === "cram/subjects/night/sources") json = sources;
    else if (path === "cram/subjects/night/priorities") {
      rankingBody = route.request().postDataJSON();
      json = {
        items: [
          {
            question: "Explain the four necessary conditions for deadlock.",
            topic: "Deadlock",
            priority: "high",
            paper_count: 1,
            years: [2025],
            faculty: true,
            minutes: 60,
            reason: "Appears in 1 paper and faculty list.",
            sources: [citation],
          },
        ],
        summary: "Evidence-based study priorities; not guaranteed.",
        minutes: 60,
        paper_count: 1,
      };
    } else if (path === "cram/subjects/night/answer") {
      const body = route.request().postDataJSON();
      answerQuestion = body.question;
      answerMode = body.mode;
      json = {
        question: body.question,
        mode: body.mode,
        status: "grounded",
        sections: [
          {
            heading: "Key points",
            text: "Mutual exclusion; hold and wait; no preemption; circular wait.",
          },
        ],
        sources: [citation],
        model_mode: "local_retrieval",
        disclaimer: "From your attached material, verify the original.",
      };
    }
    await route.fulfill({ status, json });
  });
  await page.goto("/exam");
  await page
    .getByRole("combobox", { name: "Private subject", exact: true })
    .selectOption("night");
  await page.getByLabel("Source type", { exact: true }).selectOption("pyq");
  await page.getByLabel("Paper year, if known").fill("2025");
  await page.getByLabel("Upload PDF", { exact: true }).setInputFiles([
    {
      name: "Paper 2025.pdf",
      mimeType: "application/pdf",
      buffer: paper(
        ["1. Explain the four necessary conditions for deadlock."],
        3_000_000,
      ),
    },
    {
      name: "Scan.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4"),
    },
  ]);
  await page.getByRole("button", { name: "Add source", exact: true }).click();
  await expect(
    page.getByText(/1 source attached: Paper 2025.pdf/),
  ).toBeVisible();
  expect(largePdfText).toContain(
    "Explain the four necessary conditions for deadlock.",
  );
  await expect(
    page.getByRole("alert").filter({ hasText: "Scan.pdf" }),
  ).toBeVisible();
  await page.getByText("Paste notes / handwritten transcription").click();
  await page.getByLabel("Notes title").fill("Class notes");
  await page
    .getByLabel("Reviewed transcript")
    .fill(
      "Deadlock requires mutual exclusion, hold and wait, no preemption and circular wait.",
    );
  await page.getByRole("button", { name: "Save reviewed text" }).click();
  await expect(
    page.getByText("Reviewed text attached to this subject."),
  ).toBeVisible();
  await page
    .getByLabel("Important questions from faculty")
    .fill("Explain deadlock.");
  await page.getByRole("button", { name: "Save faculty list" }).click();
  await expect(
    page.getByText("Faculty list saved as a selected source."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Rank likely questions" }).click();
  const ranking = page.getByRole("region", { name: "Ranked study plan" });
  await expect(ranking.getByText("Study first", { exact: true })).toBeVisible();
  expect(rankingBody.faculty_document_ids).toEqual(["document-3"]);
  await expect(ranking).toContainText("Paper 2025.pdf · p. 2");
  await page
    .getByRole("button", { name: "Revision notes", exact: true })
    .click();
  await ranking
    .getByRole("button", { name: "Get answer", exact: true })
    .click();
  const notes = page.getByRole("region", { name: "Answer and revision notes" });
  await expect(notes).toContainText(
    "Mutual exclusion; hold and wait; no preemption; circular wait.",
  );
  expect(answerQuestion).toContain("necessary conditions for deadlock");
  expect(answerMode).toBe("revision-notes");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({
    path: "../../test-results/night-exam-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.emulateMedia({ media: "print" });
  await expect(notes.getByText("Key points", { exact: true })).toBeVisible();
  await expect(notes.getByRole("button", { name: "Print notes" })).toBeHidden();
  await expect(ranking).toContainText("Paper 2025.pdf");
});
