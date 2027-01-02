import { ApiError, api, base, type Models } from "@/lib/api";

export const MAX_PDF_BYTES = 50_000_000;
export const MAX_PDF_PAGES = 120;
const MAX_PAGE_CHARS = 12_000;
const MAX_JSON_BYTES = 3_500_000;
const RAW_PDF_BYTES = 2_000_000;

type Progress = (message: string) => void;
export type ImportedPDF = {
  document: Models["Document"];
  emptyPages: number[];
};

// Keep the actual page numbers so a fully scanned PDF can be handed to the
// consent-gated scan panel without forcing the student to choose it again.
export class ImageOnlyPdfError extends ApiError {
  constructor(public pages: number[]) {
    super(
      422,
      "This PDF is scanned or image-only. Use Scan handwritten notes / diagrams to recognize it.",
    );
  }
}

async function extractInBrowser(file: File, progress: Progress) {
  progress("Reading PDF in your browser…");
  const pdfjs = await import("pdfjs-dist");
  const asset = "/pdfjs/";
  pdfjs.GlobalWorkerOptions.workerSrc = asset + "pdf.worker.min.mjs";
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: asset + "cmaps/",
    cMapPacked: true,
    standardFontDataUrl: asset + "standard_fonts/",
    wasmUrl: asset + "wasm/",
    iccUrl: asset + "iccs/",
    disableFontFace: true,
    useSystemFonts: false,
    maxImageSize: 16_000_000,
  });
  const pages: string[] = [];
  const emptyPages: number[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new ApiError(
              422,
              "PDF processing timed out. Try a smaller section.",
            ),
          ),
        90_000,
      );
    });
    await Promise.race([
      (async () => {
        const document = await task.promise;
        if (document.numPages > MAX_PDF_PAGES)
          throw new ApiError(
            422,
            "This PDF has more than 120 pages. Split by chapter to keep citations reliable.",
          );
        for (let index = 1; index <= document.numPages; index++) {
          progress(`Reading page ${index} of ${document.numPages}…`);
          const page = await document.getPage(index);
          try {
            const content = await page.getTextContent();
            const text = content.items
              .map((item) =>
                "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
              )
              .join("")
              .replace(/\u0000/g, "")
              .replace(/\f/g, "\n")
              .trim();
            if (text.length > MAX_PAGE_CHARS)
              throw new ApiError(
                422,
                `Page ${index} contains too much text. Split or simplify that page.`,
              );
            if (!text) emptyPages.push(index);
            pages.push(text);
          } finally {
            page.cleanup();
          }
        }
      })(),
      timeout,
    ]);
    if (!pages.some(Boolean)) throw new ImageOnlyPdfError(emptyPages);
    const payload = { name: file.name.slice(0, 100), text: pages.join("\f") };
    if (
      new TextEncoder().encode(JSON.stringify(payload)).byteLength >
        MAX_JSON_BYTES ||
      new TextEncoder().encode(payload.text).byteLength > 2_000_000
    )
      throw new ApiError(
        422,
        "The extracted text is too long. Split the PDF into chapters.",
      );
    return { payload, emptyPages };
  } finally {
    clearTimeout(timer);
    await task.destroy();
  }
}

export async function importPDF(
  file: File,
  account: string,
  progress: Progress,
): Promise<ImportedPDF> {
  if (file.size > MAX_PDF_BYTES)
    throw new ApiError(
      413,
      "PDF exceeds 50 MB. Split by chapter or compress it.",
    );
  if (
    !file.name.toLowerCase().endsWith(".pdf") &&
    file.type !== "application/pdf"
  )
    throw new ApiError(415, "Choose a PDF file.");
  // Maintain the validated server path for small PDFs. A 422 from the
  // server parser may be a platform dependency or PDF-format issue, and
  // browser extraction handles that without retrying a successful write.
  if (file.size <= RAW_PDF_BYTES) {
    progress("Reading PDF…");
    const response = await fetch(
      base + "/documents?name=" + encodeURIComponent(file.name.slice(0, 100)),
      {
        credentials: "include",
        method: "POST",
        headers: {
          "Content-Type": "application/pdf",
          "X-Cortex": "web",
          "X-Account": account,
        },
        body: file,
        signal: AbortSignal.timeout(15000),
      },
    );
    if (response.ok) {
      const document: Models["PDFDocument"] = await response.json();
      return { document, emptyPages: document.empty_pages ?? [] };
    }
    if (response.status === 409)
      throw new ApiError(
        409,
        "Private library capacity reached. Remove unused documents before uploading.",
      );
    if (![413, 415, 422, 503].includes(response.status))
      throw new ApiError(response.status);
  }
  let parsed: Awaited<ReturnType<typeof extractInBrowser>>;
  try {
    parsed = await extractInBrowser(file, progress);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      422,
      "Unable to read this PDF. Check whether it is damaged, password-protected or image-only.",
    );
  }
  progress("Saving page text to your private library…");
  try {
    const document = await api<Models["Document"]>(
      "/documents/text",
      "POST",
      parsed.payload,
      account,
    );
    return { document, emptyPages: parsed.emptyPages };
  } catch (error) {
    if (error instanceof ApiError && error.status === 409)
      throw new ApiError(
        409,
        "Private library capacity reached. Remove unused documents before uploading.",
      );
    throw error;
  }
}
