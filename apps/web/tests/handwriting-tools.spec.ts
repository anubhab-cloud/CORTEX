import { expect, test } from "@playwright/test";

test("Scan recognition is opt-in and reviewed before saving; Eruku is a separate trial", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  const docs: { id: string; name: string }[] = [];
  const sources: {
    document_id: string;
    kind: string;
    paper_year: number | null;
    name: string;
  }[] = [];
  const saved: { name: string; text: string }[] = [];
  const calls = { scan: 0, preview: 0 };
  let statusReady = true;
  const imageData =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jM9kAAAAASUVORK5CYII=";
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
      json = { id: "ocr-test", email: "ocr@example.test", role: "student" };
    else if (path === "profile")
      json = {
        name: "Tester",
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
      json = {
        application: "healthy",
        database: "connected",
        ai: "configured",
      };
    else if (path === "quizzes/active") json = null;
    else if (
      [
        "plans",
        "quizzes/attempts",
        "analytics/learning",
        "cram/subjects/ocr/evidence",
      ].includes(path)
    )
      json = [];
    else if (path === "cram/subjects")
      json = [{ id: "ocr", title: "Operating systems", syllabus: "Deadlock" }];
    else if (path === "documents") json = docs;
    else if (path === "documents/ocr/status")
      json = {
        ready: statusReady,
        vision_model: "Qwen fixture",
        handwriting_ocr: "OCR.Space Engine 3 fixture",
        dedicated_ocr_ready: true,
        max_bytes: 1500000,
        max_pages: 4,
      };
    else if (path === "documents/ocr") {
      calls.scan++;
      expect(url.searchParams.get("consent")).toBe("true");
      expect(route.request().headers()["content-type"]).toBe("application/pdf");
      expect(route.request().postDataBuffer()?.toString()).toContain("%PDF");
      json = {
        review_required: true,
        provider:
          "Partial scan: Qwen (review flags identify unavailable sources)",
        pages: [
          {
            page: 1,
            text: "First raw line",
            visuals: "Diagram: four squares",
            uncertainties: ["Formula unclear"],
            merged_text: "First draft",
          },
          {
            page: 2,
            text: "Second raw line",
            visuals: "",
            uncertainties: [],
            merged_text: "Second draft",
          },
        ],
      };
    } else if (path === "documents/text" && method === "POST") {
      saved.push(route.request().postDataJSON());
      const doc = { id: "reviewed", name: saved[0].name };
      docs.push(doc);
      json = doc;
      status = 201;
    } else if (path === "cram/subjects/ocr/sources" && method === "POST") {
      const body = route.request().postDataJSON();
      sources.push({ ...body, name: docs[0].name });
      await route.fulfill({ status: 204 });
      return;
    } else if (path === "cram/subjects/ocr/sources") json = sources;
    else if (path === "cram/subjects/ocr/answer") {
      const body = route.request().postDataJSON();
      json = {
        question: body.question,
        mode: body.mode,
        status: "grounded",
        sections: [{ heading: "Key points", text: "First corrected line" }],
        sources: [
          {
            document_id: "reviewed",
            name: "Scanned notes.pdf",
            page: 1,
            excerpt: "First corrected line",
          },
        ],
        model_mode: "local",
        disclaimer: "Check the original.",
      };
    } else if (path === "handwriting/status") json = { ready: statusReady };
    else if (path === "handwriting/preview") {
      calls.preview++;
      const body = route.request().postDataJSON();
      expect(body).toEqual({ text: "Read the page", consent: true });
      if (calls.preview === 1) {
        json = {
          text: body.text,
          provider: "Eruku fixture",
          image_data_url: imageData,
        };
      } else {
        status = 429;
        json = { message: "The trial quota has been reached." };
      }
    }
    await route.fulfill({ status, json });
  });
  await page.goto("/exam");
  await page
    .getByRole("combobox", { name: "Private subject", exact: true })
    .selectOption("ocr");
  await page.getByText("Scan handwritten notes / diagrams").click();
  await page.getByLabel("Scan or note photo").setInputFiles({
    name: "Scanned notes.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4"),
  });
  const extract = page.getByRole("button", { name: "Extract text for review" });
  await expect(extract).toBeDisabled();
  expect(calls.scan).toBe(0);
  await page.getByLabel(/I consent to sending this file/).check();
  await extract.click();
  await expect(
    page.getByRole("region", { name: "Review recognition draft" }),
  ).toBeVisible();
  await expect(page.getByText("Formula unclear")).toBeVisible();
  await expect(page.getByText(/Partial draft ready/)).toBeVisible();
  expect(saved).toEqual([]);
  const save = page.getByRole("button", { name: "Save reviewed scan" });
  await expect(save).toBeDisabled();
  await page.getByLabel(/I checked the original/).check();
  await page
    .getByLabel("Editable transcript, page 1")
    .fill("First corrected line");
  await expect(save).toBeDisabled();
  await page.getByLabel("Reviewed source type").selectOption("pyq");
  await page.getByLabel("Reviewed paper year, if known").fill("2025");
  await page.getByLabel(/I checked the original/).check();
  await save.click();
  await expect(
    page.getByText(
      "Reviewed draft saved and attached to this private subject.",
    ),
  ).toBeVisible();
  expect(saved[0]).toEqual({
    name: "Scanned notes.pdf",
    text: "First corrected line\fSecond draft",
  });
  expect(sources[0]).toMatchObject({
    document_id: "reviewed",
    paper_year: 2025,
    kind: "pyq",
  });
  await page
    .getByLabel("Question or topic", { exact: true })
    .fill("Explain deadlock");
  await page.getByRole("button", { name: "Get exam-ready answer" }).click();
  const notes = page.getByRole("region", { name: "Answer and revision notes" });
  await expect(notes).toContainText("First corrected line");
  await notes.getByLabel("Handwritten-style notes").check();
  await expect(notes).toHaveAttribute("data-handwritten", "true");
  expect(
    await notes.locator(".night-note-section p").evaluate(async (element) => {
      await document.fonts.ready;
      return {
        font: getComputedStyle(element).fontFamily,
        loaded: document.fonts.check('20px "Caveat Notes"'),
      };
    }),
  ).toMatchObject({
    font: expect.stringContaining("Caveat Notes"),
    loaded: true,
  });
  await page.getByText("Experimental", { exact: true }).click();
  await page.getByLabel("Short line to render (English)").fill("Read the page");
  const generate = page.getByRole("button", {
    name: "Generate handwriting preview",
  });
  await expect(generate).toBeDisabled();
  expect(calls.preview).toBe(0);
  await page.getByLabel(/I agree to send only this line/).check();
  await generate.click();
  await expect(
    page.getByRole("img", {
      name: "Generated handwriting preview of: Read the page",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Download image" }),
  ).toBeVisible();
  await expect(generate).toBeDisabled();
  await page.getByLabel(/I agree to send only this line/).check();
  await generate.click();
  await expect(
    page.getByRole("alert").filter({ hasText: "trial quota" }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Generated handwriting preview/ }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ media: "print" });
  await expect(generate).toBeHidden();
  await expect(notes.getByText("Key points")).toBeVisible();
  await expect(notes.getByLabel("Handwritten-style notes")).toBeHidden();
  await expect(
    page.getByText("Operating systems revision sheet", { exact: true }),
  ).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  statusReady = false;
  await page.reload();
  await page
    .getByRole("combobox", { name: "Private subject", exact: true })
    .selectOption("ocr");
  await page.getByText("Scan handwritten notes / diagrams").click();
  await expect(
    page.getByText(/Recognition is not available right now/),
  ).toBeVisible();
  await expect(extract).toBeDisabled();
  await page.getByText("Experimental", { exact: true }).click();
  await page
    .getByLabel("Short line to render (English)")
    .fill("Local style without an AI key");
  const before = calls.preview;
  await expect(generate).toBeDisabled();
  const local = page.getByRole("button", {
    name: "Create local handwriting image",
  });
  await expect(local).toBeEnabled();
  await local.click();
  const localImage = page.getByRole("img", {
    name: "Local handwriting-style image of: Local style without an AI key",
  });
  await expect(localImage).toBeVisible();
  await expect(localImage).toHaveAttribute("src", /^data:image\/png;base64,/);
  expect(
    await localImage.evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBeGreaterThanOrEqual(460);
  const download = page.getByRole("link", { name: "Download local PNG" });
  await expect(download).toHaveAttribute(
    "download",
    "cortex-local-handwriting.png",
  );
  expect(calls.preview).toBe(before);
  await expect(generate).toBeDisabled();
});

test("large scanned PDF sends only consented page images and preserves reviewed original numbers on partial quota", async ({
  page,
}) => {
  const { scannedBook } = await import("./pdf-fixture");
  let requests = 0;
  let saved: { name: string; text: string } | undefined;
  const payloads: Buffer[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname.split("/api/v1/")[1];
    let json: unknown = [];
    let status = 200;
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": new URL(page.url()).origin,
          "Access-Control-Allow-Credentials": "true",
          "Access-Control-Allow-Headers": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        },
      });
      return;
    }
    if (path === "auth/me")
      json = {
        id: "ocr-test",
        email: "independent@example.test",
        role: "student",
      };
    if (path === "profile")
      json = {
        name: "Test",
        semester: 5,
        exams: [],
        minutes: 60,
        language: "en",
        locale: "en",
        subjects: [],
      };
    if (path === "catalog") json = { graph: { nodes: [], edges: [] } };
    if (path === "dashboard")
      json = { progress: [], summary: { completed: 0, total: 0 } };
    if (path === "system/status")
      json = {
        application: "healthy",
        database: "connected",
        ai: "configured",
      };
    if (path === "quizzes/active") json = null;
    if (path === "cram/subjects")
      json = [{ id: "ocr", title: "AI", syllabus: "AI" }];
    if (path === "documents/ocr/status")
      json = {
        ready: true,
        vision_model: "vision fixture",
        handwriting_ocr: "OCR fixture",
        dedicated_ocr_ready: true,
        max_bytes: 1500000,
        max_pages: 4,
      };
    if (path === "documents/ocr") {
      requests++;
      expect(url.searchParams.get("consent")).toBe("true");
      expect(route.request().headers()["content-type"]).toBe("image/jpeg");
      const image = route.request().postDataBuffer()!;
      expect(image.subarray(0, 2)).toEqual(Buffer.from([255, 216]));
      expect(image.length).toBeLessThanOrEqual(1500000);
      payloads.push(image);
      if (requests === 1)
        json = {
          review_required: true,
          provider: "Fixture",
          pages: [
            {
              page: 1,
              text: "Recognized",
              visuals: "",
              uncertainties: [],
              merged_text: "Editable result",
            },
          ],
        };
      else {
        status = 429;
        json = { message: "Quota reached." };
      }
    }
    if (path === "documents/text" && route.request().method() === "POST") {
      saved = route.request().postDataJSON();
      json = { id: "reviewed", name: saved?.name };
      status = 201;
    }
    await route.fulfill({ status, json });
  });
  await page.goto("/exam");
  await page
    .getByRole("combobox", { name: "Private subject", exact: true })
    .selectOption("ocr");
  await page.getByText("Scan handwritten notes / diagrams").click();
  const buffer = scannedBook();
  expect(buffer.length).toBeGreaterThan(2_000_000);
  const file = test.info().outputPath("Lecture scans.pdf");
  const { writeFile, mkdir } = await import("node:fs/promises");
  const { dirname } = await import("node:path");
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, buffer);
  await page.getByLabel("Scan or note photo").setInputFiles(file);
  const selector = page.getByLabel(/PDF pages to scan/),
    consent = page.getByLabel(/I consent to sending/),
    extract = page.getByRole("button", { name: "Extract text for review" });
  await expect(extract).toBeDisabled();
  await selector.fill("4");
  await consent.check();
  await extract.click();
  await expect(
    page.locator(".handwriting-tool").getByRole("alert"),
  ).toContainText("This PDF has 3 pages");
  expect(requests).toBe(0);
  await selector.fill("2, 3");
  await expect(extract).toBeDisabled();
  await consent.check();
  await extract.click();
  await expect(
    page.locator(".handwriting-tool").getByRole("alert"),
  ).toContainText("Stopped at page 3. 1 of 2 drafts ready");
  expect(requests).toBe(2);
  expect(payloads[0].equals(payloads[1])).toBe(false);
  expect(saved).toBeUndefined();
  const draft = page.getByLabel("Editable transcript, page 2");
  await expect(draft).toHaveValue("Editable result");
  await draft.fill("Reviewed second page");
  const save = page.getByRole("button", { name: "Save reviewed scan" });
  await expect(save).toBeDisabled();
  await page.getByLabel(/I checked the original/).check();
  await save.click();
  await expect(
    page.getByText(
      "Reviewed draft saved and attached to this private subject.",
    ),
  ).toBeVisible();
  expect(saved).toEqual({
    name: "Lecture scans.pdf",
    text: "\fReviewed second page",
  });
});
