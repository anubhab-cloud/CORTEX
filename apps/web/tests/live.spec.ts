import { test, expect } from "@playwright/test";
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
function pdf() {
  const stream = "BT /F1 12 Tf 24 100 Td (A queue records BFS frontier.) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
  ];
  let body = "%PDF-1.4\n";
  const starts = [];
  for (const [i, obj] of objects.entries()) {
    starts.push(body.length);
    body += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
  }
  const xref = body.length;
  body +=
    "xref\n0 6\n0000000000 65535 f \n" +
    starts.map((i) => String(i).padStart(10, "0") + " 00000 n \n").join("") +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
    xref +
    "\n%%EOF\n";
  return Buffer.from(body, "ascii");
}
test("Private PDF and disabled voice fallback", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 960 });
  await page.goto("/live");
  await expect(page.getByLabel("Browser voice draft")).toBeVisible();
  await page.locator(".live-provider > summary").click();
  await expect(
    page.getByRole("button", { name: "Start voice" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("link", { name: /Continue in text/ }),
  ).toBeVisible();
  await page
    .getByLabel("PDF file")
    .setInputFiles({
      name: "Synthetic.pdf",
      mimeType: "application/pdf",
      buffer: pdf(),
    });
  await page.getByRole("button", { name: "Upload PDF" }).click();
  await expect(
    page.getByText("A queue records BFS frontier.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Find evidence").fill("frontier");
  await page.getByRole("button", { name: "Find passages" }).click();
  await expect(
    page.getByRole("button", { name: "Synthetic.pdf · page 1" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  if (process.env.EXAM_SHOTS)
    await page.screenshot({
      path: "../../docs/screens/stage6/documents-360.png",
      fullPage: true,
    });
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("No uploaded documents.")).toBeVisible();
});
test("Microphone denial stops before token issuance", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: () =>
        Promise.reject(new DOMException("Denied", "NotAllowedError")),
    });
  });
  await page.route("**/live/status", (route) =>
    route.fulfill({ json: { ready: true, model: "fixture" } }),
  );
  let requested = false;
  await page.route("**/live/session", (route) => {
    requested = true;
    return route.abort();
  });
  await page.goto("/live");
  await page.getByRole("checkbox", { name: /Allow this session/ }).check();
  await page.getByRole("button", { name: "Start voice" }).click();
  await expect(page.getByText("Microphone permission denied")).toBeVisible();
  expect(requested).toBe(false);
});
