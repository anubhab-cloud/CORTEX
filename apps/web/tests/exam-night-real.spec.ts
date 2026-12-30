import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

// Tiny, original selectable-text PDFs with real xref tables.
function paper(lines: string[]) {
  const escape = (value: string) => value.replace(/[()\\]/g, "\\$&");
  const stream =
    "BT /F1 12 Tf 50 740 Td " +
    lines
      .map((line, i) => (i ? "0 -22 Td " : "") + "(" + escape(line) + ") Tj")
      .join("\n") +
    "\nET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " +
      Buffer.byteLength(stream) +
      " >>\nstream\n" +
      stream +
      "endstream",
  ];
  let value = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(value));
    value += index + 1 + " 0 obj\n" + object + "\nendobj\n";
  });
  const xref = Buffer.byteLength(value);
  value +=
    "xref\n0 " +
    offsets.length +
    "\n0000000000 65535 f \n" +
    offsets
      .slice(1)
      .map((offset) => String(offset).padStart(10, "0") + " 00000 n \n")
      .join("") +
    "trailer\n<< /Size " +
    offsets.length +
    " /Root 1 0 R >>\nstartxref\n" +
    xref +
    "\n%%EOF\n";
  return Buffer.from(value);
}

test("real student uploads notes and multiple PYQs, ranks faculty priorities and reads grounded answers", async ({
  page,
}) => {
  test.setTimeout(75000);
  page.setDefaultTimeout(15000);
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
      "Breadth-first search (BFS) explores graphs level by level using a FIFO queue. BFS enqueues unvisited neighbors, marks them visited and processes the next node. Starting at A with neighbors B and C, BFS visits A, B, C.",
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
      buffer: paper([
        "1. Explain breadth-first search (BFS). (10 marks)",
        "2. Explain propositional logic. (5 marks)",
      ]),
    },
  ]);
  await page.getByRole("button", { name: "Add source", exact: true }).click();
  await expect(
    materials.locator("li").filter({ hasText: "2024 paper.pdf" }).first(),
  ).toBeVisible();
  await page
    .getByLabel("Important questions from faculty")
    .fill("Explain breadth-first search (BFS).");
  await page.getByRole("button", { name: "Rank likely questions" }).click();
  const rank = page.getByRole("region", { name: "Ranked study plan" });
  await expect(rank).toContainText("breadth-first search");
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
  await result.screenshot({
    path: "/tmp/cortex-night-real-answer.png",
    animations: "disabled",
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
