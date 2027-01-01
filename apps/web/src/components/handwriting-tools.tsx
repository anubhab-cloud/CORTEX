"use client";

import { useEffect, useRef, useState } from "react";
import { ScanText, PenLine, FileImage } from "lucide-react";
import { api, ApiError, base, message } from "@/lib/api";

import { MAX_PDF_BYTES } from "@/lib/pdf-import";
import { readScanPages, scanPageSelection } from "@/lib/scan-pages";

type OCRStatus = {
  ready: boolean;
  vision_model: string;
  handwriting_ocr: string;
  dedicated_ocr_ready: boolean;
  max_bytes: number;
  max_pages: number;
};
type DraftPage = {
  page: number;
  text: string;
  visuals: string;
  uncertainties: string[];
  merged_text: string;
};
type OCRResult = {
  pages: DraftPage[];
  provider: string;
  review_required: boolean;
};
type HandwritingStatus = { ready: boolean };
type HandwritingResult = {
  image_data_url: string;
  text: string;
  provider: string;
};
type SourceKind = "theory" | "pyq" | "faculty";
export type ScanSuggestion = {
  file: File;
  pages: number[];
  kind: SourceKind;
  year: number | null;
};

const MAX_PAGE_CHARS = 12000;
const MAX_LINE_CHARS = 80;
const ENGLISH_LINE = /^[\x20-\x7e]+$/;

async function providerRequest<T>(
  path: string,
  accountId: string,
  body: BodyInit,
  contentType: string,
  controller: AbortController,
  timeout: number,
): Promise<T> {
  const response = await fetch(base + path, {
    credentials: "include",
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": contentType,
      "X-Cortex": "web",
      "X-Account": accountId,
    },
    body,
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(timeout)]),
  });
  if (!response.ok) {
    let detail = "";
    try {
      const error = await response.json();
      if (typeof error?.message === "string") detail = error.message;
    } catch {
      // Keep provider errors generic rather than exposing provider responses.
    }
    throw new ApiError(
      response.status,
      detail ||
        ({
          413: "This file exceeds the trial limit.",
          422: "This input is not supported. Review the file or text.",
          429: "The trial quota or rate limit has been reached. Try later.",
          503: "The trial provider is unavailable or not configured.",
          504: "The provider did not finish in time. Try again later.",
        }[response.status] ??
          "The trial request did not complete."),
    );
  }
  return response.json();
}

function useProviderStatus<T>(path: string, accountId: string) {
  const [state, setState] = useState<T | null | undefined>(undefined);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void api<T>(path, "GET", undefined, accountId)
      .then((data) => {
        if (active) setState(data);
      })
      .catch(() => {
        if (active) setState(null);
      });
    return () => {
      active = false;
    };
  }, [path, version, accountId]);
  return {
    state,
    retry: () => {
      setState(undefined);
      setVersion((n) => n + 1);
    },
  };
}

function ServiceBadge({ ready }: { ready: boolean | undefined }) {
  return (
    <span className="handwriting-badge" data-ready={ready === true}>
      {ready === undefined
        ? "Checking"
        : ready
          ? "Trial configured"
          : "Unavailable"}
    </span>
  );
}

function fileType(file: File) {
  if (file.type) return file.type;
  if (/\.pdf$/i.test(file.name)) return "application/pdf";
  if (/\.png$/i.test(file.name)) return "image/png";
  if (/\.jpe?g$/i.test(file.name)) return "image/jpeg";
  return "";
}

export function VisualImport({
  accountId,
  onSave,
  disabled,
  suggestions = [],
}: {
  accountId: string;
  disabled: boolean;
  suggestions?: ScanSuggestion[];
  onSave: (
    title: string,
    text: string,
    kind: SourceKind,
    year: number | null,
  ) => Promise<void>;
}) {
  const { state: config, retry } = useProviderStatus<OCRStatus>(
    "/documents/ocr/status",
    accountId,
  );
  const activeRef = useRef<AbortController | null>(null);
  useEffect(() => () => activeRef.current?.abort(), []);
  const input = useRef<HTMLInputElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (suggestions.length && details.current) details.current.open = true;
  }, [suggestions.length]);
  const [file, chooseFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState("");
  const [pageSelection, setPageSelection] = useState("");
  const [consent, setConsent] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [result, setResult] = useState<OCRResult>();
  const [drafts, setDrafts] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<SourceKind>("theory");
  const [year, setYear] = useState("");
  const [busy, setBusy] = useState<"scan" | "save" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const previewUrlRef = useRef("");
  useEffect(() => () => URL.revokeObjectURL(previewUrlRef.current), []);
  function updateFile(next: File | null) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url =
      next && fileType(next).startsWith("image/")
        ? URL.createObjectURL(next)
        : "";
    previewUrlRef.current = url;
    chooseFile(next);
    setLocalPreview(url);
  }

  const supportsPdf = !!config && config.max_pages > 1;
  const ready = config?.ready === true;
  const allowed = supportsPdf
    ? ["image/jpeg", "image/png", "application/pdf"]
    : ["image/jpeg", "image/png"];
  const max = config?.max_bytes || 1500000;
  const draftValid =
    drafts.some((value) => value.trim()) &&
    drafts.every(
      (value) => value.length <= MAX_PAGE_CHARS && !/[\f\x00]/.test(value),
    );

  function prepareSuggestion(suggestion: ScanSuggestion) {
    if (busy || disabled || result) return;
    updateFile(suggestion.file);
    if (input.current) input.current.value = "";
    setPageSelection(suggestion.pages.join(", "));
    setKind(suggestion.kind);
    setYear(suggestion.year?.toString() ?? "");
    setConsent(false);
    setReviewed(false);
    setDrafts([]);
    setError("");
    setNotice("Pages selected. Confirm consent before recognition.");
  }

  function draftTitle(selectedFile: File, pages: number[]) {
    if (
      !pages.length ||
      !suggestions.some((item) => item.file === selectedFile)
    )
      return selectedFile.name.slice(0, 100);
    const suffix = " [OCR pages " + pages.join(", ") + "]";
    return selectedFile.name.slice(0, 100 - suffix.length) + suffix;
  }

  async function scan() {
    if (!ready || !consent || !file || disabled || busy) return;
    setError("");
    setNotice("");
    setResult(undefined);
    setDrafts([]);
    setReviewed(false);
    const type = fileType(file);
    if (
      !allowed.includes(type) ||
      file.size === 0 ||
      file.size > (type === "application/pdf" ? MAX_PDF_BYTES : max)
    ) {
      setError("Choose a supported file within the trial limit.");
      return;
    }
    const selected =
      type === "application/pdf" && (file.size > max || !!pageSelection.trim());
    let selectedPages: number[] = [];
    if (selected) {
      try {
        selectedPages = scanPageSelection(
          pageSelection,
          Math.min(4, config?.max_pages || 1),
        );
      } catch (e) {
        setError(message(e));
        return;
      }
    }
    const controller = new AbortController();
    activeRef.current = controller;
    setBusy("scan");
    setConsent(false);
    let completed = 0;
    let partial = false;
    let current = selectedPages[0];
    const request = async (body: BodyInit, mime: string, pageLimit: number) => {
      const data = await providerRequest<OCRResult>(
        "/documents/ocr?consent=true",
        accountId,
        body,
        mime,
        controller,
        180000,
      );
      if (
        data.review_required !== true ||
        !Array.isArray(data.pages) ||
        data.pages.length === 0 ||
        data.pages.length > pageLimit ||
        data.pages.some(
          (page, index) =>
            page.page !== index + 1 ||
            typeof page.merged_text !== "string" ||
            typeof page.text !== "string" ||
            typeof page.visuals !== "string" ||
            !Array.isArray(page.uncertainties),
        )
      ) {
        throw new Error("Unexpected draft format");
      }
      partial ||= data.provider.startsWith("Partial scan:");
      return data;
    };
    try {
      if (selected) {
        setNotice("Preparing selected pages on your device…");
        const received: DraftPage[] = [];
        await readScanPages(
          file,
          selectedPages,
          max,
          controller.signal,
          async (n, jpeg) => {
            current = n;
            setNotice(
              `Reading page ${n} (${completed + 1} of ${selectedPages.length})…`,
            );
            const data = await request(jpeg, "image/jpeg", 1);
            controller.signal.throwIfAborted();
            received.push({ ...data.pages[0], page: n });
            completed++;
            setResult({
              ...data,
              pages: [...received],
              provider: partial
                ? "Partial scan: review flags identify unavailable sources on each page"
                : data.provider,
            });
            setDrafts(received.map((p) => p.merged_text));
            setTitle(draftTitle(file, selectedPages));
            current = selectedPages[completed];
          },
        );
      } else {
        const data = await request(file, type, config?.max_pages || 1);
        if (controller.signal.aborted) return;
        setResult(data);
        setDrafts(data.pages.map((page) => page.merged_text));
        setTitle(file.name.slice(0, 100));
      }
      setNotice(
        partial
          ? "Partial draft ready. Some recognition providers could not read every page. Review the flagged pages against the original before saving."
          : "Draft ready. Compare with the original and correct anything uncertain.",
      );
    } catch (e) {
      if (!controller.signal.aborted) setNotice("");
      if (!controller.signal.aborted)
        setError(
          (selected
            ? `Stopped at page ${current}. ${completed} of ${selectedPages.length} drafts ready for review. `
            : "") +
            (e instanceof ApiError
              ? e.status === 502
                ? "Recognition did not return readable content. Try a clear image of one page, select fewer PDF pages, or paste reviewed text below."
                : e.message
              : e instanceof DOMException && e.name === "TimeoutError"
                ? "The provider did not finish in time. Retry or paste reviewed text."
                : "Recognition did not complete. Try later or paste reviewed text."),
        );
    } finally {
      if (activeRef.current === controller) {
        activeRef.current = null;
        setBusy(null);
      }
    }
  }

  async function save() {
    if (
      !result ||
      !reviewed ||
      !draftValid ||
      !title.trim() ||
      busy ||
      disabled
    )
      return;
    const paperYear = kind === "pyq" && year ? Number(year) : null;
    if (
      paperYear !== null &&
      (!Number.isInteger(paperYear) || paperYear < 1900 || paperYear > 2100)
    )
      return setError("Enter a paper year between 1900 and 2100.");
    setError("");
    setNotice("");
    setBusy("save");
    try {
      await onSave(
        title.trim(),
        Array.from(
          { length: result.pages[result.pages.length - 1].page },
          (_, i) => {
            const index = result.pages.findIndex((p) => p.page === i + 1);
            return index === -1 ? "" : drafts[index].trim();
          },
        ).join("\f"),
        kind,
        paperYear,
      );
      setResult(undefined);
      setDrafts([]);
      setReviewed(false);
      updateFile(null);
      setTitle("");
      setYear("");
      setKind("theory");
      if (input.current) input.current.value = "";
      setNotice("Reviewed draft saved and attached to this private subject.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <details ref={details} className="cram-transcript handwriting-tool">
      <summary>
        <span>
          <ScanText size={17} aria-hidden="true" /> Scan handwritten notes /
          diagrams
        </span>
        <ServiceBadge ready={config === undefined ? undefined : ready} />
      </summary>
      <div className="handwriting-tool-body">
        <p className="night-help">
          Extract text and describe visuals from a scan or note photo.
          Recognition creates a draft only; it never attaches notes
          automatically.
        </p>
        {!!suggestions.length && (
          <div
            className="handwriting-empty"
            aria-label="Image-only pages detected"
          >
            <p className="night-help">
              These imported pages have no selectable text. Prepare a batch of
              up to four pages to recognize; nothing is sent until you consent.
            </p>
            {suggestions.map((suggestion, index) => (
              <button
                key={index}
                type="button"
                className="btn secondary"
                disabled={disabled || !!busy || !!result}
                onClick={() => prepareSuggestion(suggestion)}
              >
                Prepare {suggestion.file.name} · pages{" "}
                {suggestion.pages.join(", ")}
              </button>
            ))}
          </div>
        )}
        {!ready && config !== undefined && (
          <div className="handwriting-empty">
            <p className="night-help">
              Recognition is not available right now. Use the
              reviewed-transcript form below instead.
            </p>
            <button type="button" className="link" onClick={retry}>
              Check availability
            </button>
          </div>
        )}
        {config && (
          <p className="night-help">
            Vision: {config.vision_model} · Handwriting OCR:{" "}
            {config.handwriting_ocr}
          </p>
        )}
        <label className="cram-drop handwriting-file">
          <span>
            <FileImage size={18} aria-hidden="true" /> Choose a scan or note
            photo
          </span>
          <input
            ref={input}
            className="field"
            type="file"
            aria-label="Scan or note photo"
            accept={allowed.join(",")}
            disabled={disabled || !!busy}
            onChange={(event) => {
              updateFile(event.target.files?.[0] ?? null);
              setPageSelection("");
              setResult(undefined);
              setDrafts([]);
              setReviewed(false);
              setConsent(false);
              setError("");
              setNotice("");
            }}
          />
          {file && <small className="night-help">Selected: {file.name}</small>}
          <small className="night-help">
            JPEG/PNG: up to {Math.round(max / 1000).toLocaleString()} KB.
            {supportsPdf &&
              ` PDF: up to 50 MB and 120 pages; select up to ${Math.min(4, config!.max_pages)} pages at a time. Small PDFs up to ${config!.max_pages} pages can be sent whole.`}
          </small>
        </label>
        {file && fileType(file) === "application/pdf" && (
          <label>
            PDF pages to scan {file.size > max ? "(required)" : "(optional)"}
            <input
              className="field"
              placeholder="e.g. 2, 5"
              value={pageSelection}
              disabled={!!busy || disabled || !!result}
              onChange={(event) => {
                setPageSelection(event.target.value);
                setConsent(false);
                setError("");
              }}
            />
            <small className="night-help">
              Selected pages are converted on your device. Only those page
              images are sent, one at a time, against your OCR quota.
            </small>
          </label>
        )}
        <label className="handwriting-consent">
          <input
            type="checkbox"
            checked={consent}
            disabled={disabled || !!busy || !ready}
            onChange={(event) => setConsent(event.target.checked)}
          />
          <span>
            I consent to sending this file or the selected page images to Groq
            for Qwen vision and OCR.Space for dedicated handwritten text
            recognition. I have removed personal information I do not want to
            share.
          </span>
        </label>
        <div className="night-buttons">
          <button
            type="button"
            className="btn secondary"
            onClick={() => void scan()}
            disabled={
              !ready ||
              !consent ||
              !file ||
              !!busy ||
              disabled ||
              !!result ||
              (fileType(file) === "application/pdf" &&
                file.size > max &&
                !pageSelection.trim())
            }
          >
            {busy === "scan" ? "Reading scan…" : "Extract text for review"}
          </button>
          {busy === "scan" && (
            <button
              type="button"
              className="link"
              onClick={() => {
                activeRef.current?.abort();
                setNotice(
                  "Stopped waiting. The provider may still finish that request.",
                );
              }}
            >
              Stop waiting
            </button>
          )}
        </div>
        {notice && (
          <p role="status" className="night-help">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="night-warning">
            {error}
          </p>
        )}
        {busy === "scan" && (
          <p className="night-help" role="status">
            Preparing a draft. Nothing has been saved.
          </p>
        )}
        {result && (
          <section
            aria-label="Review recognition draft"
            className="handwriting-review"
          >
            <div className="night-form-header">
              <ScanText size={19} aria-hidden="true" />
              <div>
                <strong>Review before adding to your notes</strong>
                <p>
                  {result.provider} · {result.pages.length} page
                  {result.pages.length === 1 ? "" : "s"}
                </p>
              </div>
            </div>
            <p className="night-help">
              Model output can misread handwriting, formulas, and diagrams.
              Check the original page and fix the merged text.
            </p>
            {localPreview && (
              <details className="handwriting-original">
                <summary>See original image</summary>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={localPreview}
                  alt="Your selected scan, for comparison with the draft"
                />
              </details>
            )}
            {result.pages.map((page, i) => (
              <div className="handwriting-page" key={page.page}>
                <strong>Page {page.page}</strong>
                {(page.text || page.visuals) && (
                  <details>
                    <summary>Original extraction details</summary>
                    {page.text && (
                      <p className="handwriting-extraction">
                        <b>Text</b>
                        <br />
                        {page.text}
                      </p>
                    )}
                    {page.visuals && (
                      <p className="handwriting-extraction">
                        <b>Visuals</b>
                        <br />
                        {page.visuals}
                      </p>
                    )}
                  </details>
                )}
                {page.uncertainties.length > 0 && (
                  <div className="night-warning">
                    <strong>Needs attention</strong>
                    <ul>
                      {page.uncertainties.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <label htmlFor={"ocr-page-" + page.page}>
                  Editable transcript, page {page.page}
                </label>
                <textarea
                  id={"ocr-page-" + page.page}
                  className="field"
                  rows={5}
                  maxLength={MAX_PAGE_CHARS}
                  disabled={!!busy || disabled}
                  value={drafts[i] ?? ""}
                  onChange={(event) => {
                    setReviewed(false);
                    setDrafts((old) =>
                      old.map((value, index) =>
                        index === i ? event.target.value : value,
                      ),
                    );
                  }}
                />
                {(drafts[i]?.length ?? 0) > MAX_PAGE_CHARS && (
                  <p className="night-warning">
                    Shorten this page before saving.
                  </p>
                )}
              </div>
            ))}
            <label>
              Reviewed notes title
              <input
                className="field"
                value={title}
                maxLength={100}
                disabled={!!busy || disabled}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label>
              Reviewed source type
              <select
                className="field"
                value={kind}
                disabled={!!busy || disabled}
                onChange={(event) => setKind(event.target.value as SourceKind)}
              >
                <option value="theory">Theory notes</option>
                <option value="pyq">Previous-year paper</option>
                <option value="faculty">Faculty important questions</option>
              </select>
            </label>
            {kind === "pyq" && (
              <label>
                Reviewed paper year, if known
                <input
                  type="number"
                  min={1900}
                  max={2100}
                  className="field"
                  value={year}
                  disabled={!!busy || disabled}
                  onChange={(event) => setYear(event.target.value)}
                />
              </label>
            )}
            <label className="handwriting-consent">
              <input
                type="checkbox"
                checked={reviewed}
                disabled={!!busy || disabled}
                onChange={(event) => setReviewed(event.target.checked)}
              />
              <span>
                I checked the original and confirm this corrected transcript is
                ready to attach as a private study source.
              </span>
            </label>
            <div className="night-buttons">
              <button
                type="button"
                className="btn"
                onClick={() => void save()}
                disabled={
                  !draftValid ||
                  !title.trim() ||
                  !reviewed ||
                  !!busy ||
                  disabled
                }
              >
                {busy === "save" ? "Saving…" : "Save reviewed scan"}
              </button>
            </div>
          </section>
        )}
      </div>
    </details>
  );
}

export function HandwritingPreview({ accountId }: { accountId: string }) {
  const { state: config, retry } = useProviderStatus<HandwritingStatus>(
    "/handwriting/status",
    accountId,
  );
  const activeRef = useRef<AbortController | null>(null);
  useEffect(() => () => activeRef.current?.abort(), []);
  const [line, setLine] = useState("Learn one idea at a time.");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<HandwritingResult>();
  const [error, setError] = useState("");
  const clean = line.trim();
  const valid =
    clean.length >= 1 &&
    clean.length <= MAX_LINE_CHARS &&
    ENGLISH_LINE.test(clean);
  const ready = config?.ready === true;

  async function preview() {
    if (!ready || busy || !consent || !valid) return;
    setBusy(true);
    setError("");
    setResult(undefined);
    setConsent(false);
    const controller = new AbortController();
    activeRef.current = controller;
    try {
      const generated = await providerRequest<HandwritingResult>(
        "/handwriting/preview",
        accountId,
        JSON.stringify({ text: clean, consent: true }),
        "application/json",
        controller,
        90000,
      );
      if (controller.signal.aborted) return;
      if (
        !generated?.image_data_url?.match(
          /^data:image\/(?:png|webp|jpeg);base64,[a-z0-9+/=]+$/i,
        ) ||
        generated.text !== clean ||
        typeof generated.provider !== "string"
      )
        throw new Error("Unexpected image format");
      setResult(generated);
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof ApiError
            ? e.message
            : "The handwriting trial did not finish. Your printable revision sheet is still available.",
        );
    } finally {
      if (activeRef.current === controller) {
        activeRef.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <details className="handwriting-tool handwriting-preview cram-print-control">
      <summary>
        <span>
          <PenLine size={18} aria-hidden="true" /> Handwriting preview{" "}
          <small>Experimental</small>
        </span>
        <ServiceBadge ready={config === undefined ? undefined : ready} />
      </summary>
      <div className="handwriting-tool-body">
        <p className="night-help">
          Eruku generates one handwritten line using a preset synthetic style.
          Your normal revision sheet stays selectable, printable text.
        </p>
        {!ready && config !== undefined && (
          <div className="handwriting-empty">
            <p className="night-help">
              The public Hugging Face trial is unavailable or unconfigured. You
              can still print your usual notes.
            </p>
            <button type="button" className="link" onClick={retry}>
              Check availability
            </button>
          </div>
        )}
        <label htmlFor="handwriting-line">
          Short line to render (English)
          <input
            id="handwriting-line"
            className="field"
            maxLength={MAX_LINE_CHARS}
            value={line}
            disabled={busy}
            onChange={(event) => {
              setLine(event.target.value);
              setConsent(false);
              setResult(undefined);
              setError("");
            }}
          />
        </label>
        <p className="night-help">
          {line.length}/{MAX_LINE_CHARS} characters · Single line, English
          letters, numbers and common punctuation. No personal or confidential
          information.
        </p>
        {!valid && (
          <p className="night-warning">
            Enter one short line using standard English keyboard characters.
          </p>
        )}
        <label className="handwriting-consent">
          <input
            type="checkbox"
            checked={consent}
            disabled={busy || !ready}
            onChange={(event) => setConsent(event.target.checked)}
          />
          <span>
            I agree to send only this line to the public Hugging Face Eruku
            Space. I have not included private information.
          </span>
        </label>
        <div className="night-buttons">
          <button
            className="btn secondary"
            type="button"
            disabled={!ready || !consent || !valid || busy}
            onClick={() => void preview()}
          >
            {busy ? "Generating preview…" : "Generate handwriting preview"}
          </button>
          {busy && (
            <button
              type="button"
              className="link"
              onClick={() => activeRef.current?.abort()}
            >
              Stop waiting
            </button>
          )}
        </div>
        {busy && (
          <p role="status" className="night-help">
            Waiting for the public trial. Free GPU queues can take time.
          </p>
        )}
        {error && (
          <p role="alert" className="night-warning">
            {error}
          </p>
        )}
        {result && (
          <figure className="handwriting-result">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={result.image_data_url}
              alt={"Generated handwriting preview of: " + result.text}
            />
            <figcaption>
              <strong>Generated preview</strong>
              <br />
              {result.provider} · Compare the actual image with your text; it
              may contain spelling errors.
            </figcaption>
            <a
              className="link"
              href={result.image_data_url}
              download="cortex-handwriting-preview"
            >
              Download image
            </a>
          </figure>
        )}
      </div>
    </details>
  );
}
