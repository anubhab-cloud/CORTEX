import { ApiError } from "@/lib/api";
import { MAX_PDF_BYTES, MAX_PDF_PAGES } from "./pdf-import";

// Selecting pages is deliberately explicit: never enqueue a whole book against
// a student's OCR quota. The server remains authoritative about available quota.
export function scanPageSelection(value: string, limit: number): number[] {
  const parts = value.split(",").map((part) => part.trim());
  if (!parts.length || parts.some((part) => !/^\d{1,3}$/.test(part)))
    throw new ApiError(
      422,
      "Enter individual page numbers separated by commas (for example, 2, 5).",
    );
  const nums = [...new Set(parts.map(Number))].sort((a, b) => a - b);
  if (nums.length > limit || nums.some((n) => n < 1 || n > MAX_PDF_PAGES))
    throw new ApiError(
      422,
      `Choose up to ${limit} pages, numbered 1–${MAX_PDF_PAGES}.`,
    );
  return nums;
}

export async function readScanPages(
  file: File,
  pages: number[],
  maxBytes: number,
  signal: AbortSignal,
  consume: (page: number, jpeg: Blob) => Promise<void>,
) {
  if (file.size > MAX_PDF_BYTES)
    throw new ApiError(413, "PDF exceeds 50 MB. Split it into chapters.");
  const pdfjs = await import("pdfjs-dist");
  signal.throwIfAborted();
  const asset = "/pdfjs/";
  pdfjs.GlobalWorkerOptions.workerSrc = asset + "pdf.worker.min.mjs";
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: asset + "cmaps/",
    cMapPacked: true,
    standardFontDataUrl: asset + "standard_fonts/",
    wasmUrl: asset + "wasm/",
    iccUrl: asset + "iccs/",
    useSystemFonts: false,
    maxImageSize: 16_000_000,
    stopAtErrors: true,
  });
  // Abort local parsing as well as network requests; never start the next page
  // after cancellation, a provider error, or a quota response.
  let teardown: Promise<void> | undefined;
  const destroy = () => (teardown ??= task.destroy());
  const abort = () => {
    void destroy().catch(() => {});
  };
  signal.addEventListener("abort", abort, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  const startTimer = () => {
    timer = setTimeout(() => {
      timedOut = true;
      abort();
    }, 45_000);
  };
  try {
    signal.throwIfAborted();
    startTimer();
    const pdf = await task.promise;
    clearTimeout(timer);
    if (pdf.numPages > MAX_PDF_PAGES)
      throw new ApiError(422, "Split PDFs longer than 120 pages by chapter.");
    if (pages.some((n) => n > pdf.numPages))
      throw new ApiError(
        422,
        `This PDF has ${pdf.numPages} pages. Check your selection; nothing was sent.`,
      );
    for (const n of pages) {
      signal.throwIfAborted();
      startTimer();
      const page = await pdf.getPage(n);
      const canvas = document.createElement("canvas");
      let jpeg: Blob | null = null;
      try {
        const original = page.getViewport({ scale: 1 });
        const edge = Math.max(original.width, original.height);
        if (!Number.isFinite(edge) || edge <= 0)
          throw new Error("Invalid page dimensions");
        const viewport = page.getViewport({ scale: 1600 / edge });
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        await page.render({ canvas, viewport, background: "#ffffff" }).promise;
        for (const q of [0.86, 0.68, 0.48]) {
          signal.throwIfAborted();
          jpeg = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, "image/jpeg", q),
          );
          if (jpeg && jpeg.size <= maxBytes) break;
        }
        if (!jpeg || !jpeg.size || jpeg.size > maxBytes)
          throw new ApiError(
            413,
            `Page ${n} could not fit the OCR image limit. Try a cropped image instead.`,
          );
      } finally {
        clearTimeout(timer);
        page.cleanup();
        canvas.width = canvas.height = 0;
      }
      signal.throwIfAborted();
      await consume(n, jpeg);
    }
  } catch (error) {
    if (timedOut)
      throw new ApiError(422, "Page rendering timed out. Try a smaller scan.");
    if (
      signal.aborted ||
      error instanceof ApiError ||
      error instanceof DOMException
    )
      throw error;
    throw new ApiError(
      422,
      "Could not process the selected page. Check the PDF or try a clear photo.",
    );
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    await destroy();
  }
}
