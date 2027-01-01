# Private handwritten-note OCR and visual extraction

The **Read scan or photo** flow combines two actual hosted providers. The
dedicated OCR engine is OCR.Space Engine 3 (not Microsoft TrOCR, whose public
hosted inference was not verified). Qwen 3.8 27B is used for separate visual
transcription and academic diagram interpretation via Groq.

1. A signed-in student explicitly consents to sending their selected PDF or
   image to **both OCR.Space and Groq**. No profile, account ID, conversation
   history, other documents or API credentials accompany the page content.
2. A subprocess validates and downsizes the file. PDFium rasterizes every
   selected page, including scanned images and vector diagrams; the unchanged
   text layer is kept as another evidence stream. libvips normalizes JPEG/PNG with explicit format decoders. PDFium renders directly into RGB buffers. The isolated worker uses one libvips thread, disables the operation cache, strips image metadata and rejects animation.
   Only rendered page images, not the PDF container or its metadata, are sent.
   The subprocess environment contains no application secrets.
3. OCR.Space Engine 3 independently transcribes each image. Qwen transcribes
   text and describes visible labels, charts, relationships and formulas,
   explicitly reporting uncertainty. Neither is permitted to solve questions
   during extraction. Outputs are marked as drafts, with disagreement flags.
4. The API returns a separate merged, page-numbered draft with the underlying
   selectable, dedicated OCR and Qwen text fields plus visual descriptions.
   No DB writes occur. The student must compare against the original and
   explicitly save their corrected pages through the existing private text
   document upload. Only reviewed text then joins the subject's source library.

### Operator configuration

In the CORTEX deployment set the following server-only environment variables;
do not place provider credentials in client code or source control:

- `NOTES_OCR_ENABLED=true` (defaults to false)
- `OCR_SPACE_API_KEY` (a separate OCR.Space free API key)
- `GROQ_API_KEY` (a valid Groq free-plan key)
- `NOTES_OCR_DAILY_PAGES_PER_ACCOUNT=12`
- `NOTES_OCR_DAILY_PAGES_PER_INSTANCE=40`

The application status checks configuration, not key validity. Keep disabled
until real keys, account-level caps, provider privacy terms, and live testing
are approved. This route **never** tries a paid fallback or public Hugging
Face community demo with student material. Neither provider's key is returned
to the browser. The route limits requests to 1.5 MB and at most four PDF pages
per call, JPEG/PNG only for images, 2,200-pixel normalized maximum page edge,
and compressed images below 700 KB. Image/PDF parsing is resource-limited.
OCR and Qwen each receive one request per page. The app uses bounded process-local
daily counters; they are **not** a durable across-instance quota. Groq's account
free-tier request limits and OCR.Space account plan limits remain the hard caps.
OCR.Space documents 500 requests/day/IP for free API and 1,000 Engine 3
conversions/month. Actual limits can change. Do not attach billing plans solely
to enable this trial. Failure of either required provider fails closed; manual
reviewed text upload remains available.

### API

- `GET /api/v1/documents/ocr/status` (authenticated): configuration state,
  `vision_model`, `handwriting_ocr`, `dedicated_ocr_ready`, `max_bytes`, `max_pages`.
- `POST /api/v1/documents/ocr?consent=true` (authenticated, raw PDF/PNG/JPEG body,
  exact content type): `pages` array with `page`, `text`, `selectable_text`,
  `dedicated_text`, `vision_text`, `visuals`, `uncertainties`, `merged_text`,
  plus combined provider and `review_required: true`. No documents are created.
- `POST /api/v1/documents/text`: persist student-reviewed text per existing
  private document workflow.

Provider documentation: [OCR.Space API and Engine 3](https://ocr.space/ocrapi),
[OCR.Space handwriting](https://ocr.space/handwriting),
[Groq vision](https://console.groq.com/docs/vision),
[Groq rate limits](https://console.groq.com/docs/rate-limits).
A live OCR.Space Engine 3 call using its official demo key and a **synthetic**
font-rendered line returned exit code 1 and the exact expected sentence
"A stack follows LIFO." (31 Dec 2026). The demo key is not in code or production.
No real Qwen credential or live student document was used for this verification.
Five local tests passed with real rendering and mocked provider transport; OCR
accuracy across students' real handwritten pages is not measured.

### Codec dependency security update

Pillow 13.0.0 was flagged by the dependency audit for CVE-2026-137940
(GHSA-rr9w-vmjp-9cg9). The publisher's fix is scheduled for 13.1.0; this
deployment no longer needs Pillow. Explicit libvips 8.18.8 JPEG/PNG loaders,
with pyvips 3.2.0 bindings, replace it. Image normalization still outputs
stripped JPEG data and keeps the existing provider contracts and every
subprocess limit. PDFium RGBX buffers are converted without Pillow.

Verification in a fresh lockfile environment: `uv audit --locked` reported
no known vulnerabilities or adverse project statuses in 60 packages; 13 OCR
and PDF worker tests passed; strict mypy and Ruff passed. Maximum four-page
A4 rasterization and a synthetic 3500×3500 transparent PNG both worked under
the isolated worker's unchanged limits. No provider request was performed.
The Python package audit is not a comprehensive audit of bundled native
libraries; the cloud deployment and its OCR regression still need verification.
