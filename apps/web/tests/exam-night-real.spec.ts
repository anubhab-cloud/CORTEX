import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

import { paper } from "./pdf-fixture";

test("real student uploads notes and multiple PYQs, ranks faculty priorities and reads grounded answers", async ({
  page,
}, testInfo) => {
  test.setTimeout(75000);
  page.setDefaultTimeout(15000);
  const post = (path: string, data: unknown) =>
    page.request.post(
      (process.env.CORTEX_TEST_API_URL ?? "http://127.0.0.1:8000/api/v1") +
        "/" +
        path,
      {
        headers: { "X-Cortex": "web" },
        data,
      },
    );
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
        name: "Night student",
        university: "Synthetic",
        branch: "Computing",
        degree: "BEng",
        semester: 5,
        subjects: ["AI101"],
        locale: "en",
        language: "en",
        minutes: 90,
        goal: "Exam revision",
        style: "Concepts first",
        exams: [],
        show_activity: true,
      })
    ).ok(),
  ).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/exam");
  await page.getByLabel("Subject name").fill("AI final tomorrow");
  await page
    .getByLabel("Syllabus topics, one per line")
    .fill("Breadth-first search (BFS)\nDepth-first search (DFS)\nLogic");
  await page.getByRole("button", { name: "Create private subject" }).click();
  const materials = page.locator("details.cram-materials");
  await expect(materials).toBeVisible();
  if ((await materials.getAttribute("open")) === null) {
    await materials.locator("summary").first().click();
  }
  await page
    .getByText("Paste notes / handwritten transcription", { exact: true })
    .click();
  await page.getByLabel("Notes title").fill("Notebook transcription");
  await page
    .getByLabel("Reviewed transcript")
    .fill(
      "Breadth-first search (BFS) explores graphs level by level using a FIFO queue. BFS enqueues unvisited neighbors, marks them visited and processes the next node. Starting at A with neighbors B and C, BFS visits A, B, C. It is optimal when all step costs are equal because it explores by increasing depth. If step costs differ, use uniform-cost search to find a minimum-cost path.",
    );
  await page
    .getByLabel("Text source type")
    .selectOption({ label: "Theory notes" });
  await page.getByRole("button", { name: "Save reviewed text" }).click();
  await expect(
    materials
      .locator("li")
      .filter({ hasText: "Notebook transcription" })
      .first(),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Source type", exact: true })
    .selectOption({ label: "Previous-year paper" });
  await page.getByLabel("Upload PDF", { exact: true }).setInputFiles([
    ...[2021, 2022, 2025].map((year, index) => ({
      name: year + " paper.pdf",
      mimeType: "application/pdf",
      buffer: paper([
        "1. Explain breadth-first search (BFS). (10 marks)",
        [
          "2. Define an intelligent agent. (2 marks)",
          "2. Explain A* search. (5 marks)",
          "2. Describe depth-first search. (5 marks)",
        ][index],
      ]),
    })),
    {
      name: "2023 paper.pdf",
      mimeType: "application/pdf",
      buffer: paper([
        "1. Explain breadth-first search (BFS). (10 marks)",
        "2. Define a queue. (2 marks)",
      ]),
    },
    {
      name: "2024 paper.pdf",
      mimeType: "application/pdf",
      buffer: paper(
        [
          "1. Explain breadth-first search (BFS). (10 marks)",
          "2. Explain propositional logic. (5 marks)",
        ],
        3_000_000,
      ),
    },
  ]);
  await page.getByRole("button", { name: "Add source", exact: true }).click();
  await expect(
    materials.locator("li").filter({ hasText: "2024 paper.pdf" }).first(),
  ).toBeVisible();
  await expect(
    materials.locator("li").filter({ hasText: "2023 paper.pdf" }).first(),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Source type", exact: true })
    .selectOption({ label: "Faculty important questions" });
  await page.getByLabel("Upload PDF", { exact: true }).setInputFiles({
    name: "Faculty priorities.pdf",
    mimeType: "application/pdf",
    buffer: paper(["1. Explain breadth-first search (BFS)."]),
  });
  await page.getByRole("button", { name: "Add source", exact: true }).click();
  await expect(
    materials
      .locator("li")
      .filter({ hasText: "Faculty priorities.pdf" })
      .first(),
  ).toBeVisible();
  await page
    .getByLabel("Important questions from faculty")
    .fill("Explain breadth-first search (BFS).");
  await page.getByRole("button", { name: "Rank likely questions" }).click();
  const rank = page.getByRole("region", { name: "Ranked study plan" });
  await expect(rank).toContainText("breadth-first search");
  await expect(rank).toContainText("5 distinct papers analyzed");
  await rank
    .getByRole("button", { name: "Get answer", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "10 marks", exact: true }).click();
  await page
    .getByRole("button", { name: "Get exam-ready answer", exact: true })
    .click();
  const result = page.getByRole("region", {
    name: "Answer and revision notes",
  });
  await expect(result).toContainText("FIFO queue");
  await expect(result).toContainText("Notebook transcription");
  await expect(
    result.getByRole("button", { name: "Print notes" }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Question or topic", exact: true })
    .fill(
      "Which search strategy should be chosen when path costs differ, and why is BFS not guaranteed to return the cheapest path?",
    );
  await page
    .getByRole("button", { name: "Get exam-ready answer", exact: true })
    .click();
  await expect(result).toContainText(
    "uniform-cost search to find a minimum-cost path",
  );
  await expect(result).toContainText("explores by increasing depth");
  const paraphrase =
    "Why is breadth-first search not guaranteed to return a minimum-cost path when edge costs vary?";
  await page
    .getByRole("textbox", { name: "Question or topic", exact: true })
    .fill(paraphrase);
  await page
    .getByRole("button", { name: "Get exam-ready answer", exact: true })
    .click();
  const paraphrasedNote = result
    .locator(".night-note")
    .filter({ hasText: paraphrase });
  await expect(paraphrasedNote).toContainText("Sources available");
  await expect(paraphrasedNote).toContainText(
    "uniform-cost search to find a minimum-cost path",
  );
  await expect(paraphrasedNote).toContainText("explores by increasing depth");
  await expect(result.getByLabel("Handwritten-style notes")).toBeChecked();
  await result.screenshot({
    path: testInfo.outputPath("night-real-answer.png"),
    animations: "disabled",
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
