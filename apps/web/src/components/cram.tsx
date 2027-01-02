"use client";
import { useEffect, useState } from "react";
import { FileText, Layers, Moon, Upload, CheckCircle2 } from "lucide-react";
import { NightExam } from "./night-exam";
import { VisualImport, type ScanSuggestion } from "./handwriting-tools";
import "./cram.css";
import { api, ApiError, message, type Models } from "@/lib/api";
import { ImageOnlyPdfError, importPDF } from "@/lib/pdf-import";
import { useStudent } from "./student";

type Subject = Models["PersonalSubject"];
type Document = Models["Document"];
type Source = Models["PersonalSource"];
type Hit = Models["PassageHit"];
type Study = Models["StudyResult"];
type Grade = Models["PracticeResult"];
type Evidence = Models["StudyEvidence"];

export function CramWorkspace() {
  const { account } = useStudent();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selected, select] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    let active = true;
    void api<Subject[]>("/cram/subjects", "GET", undefined, account.id)
      .then((items) => {
        if (active) {
          setSubjects(items);
          select((previous) => previous || items[0]?.id || "");
        }
      })
      .catch((e) => {
        if (active) fail(message(e));
      });
    return () => {
      active = false;
    };
  }, [account.id]);
  const subject = subjects.find((item) => item.id === selected);
  return (
    <section className="my-8 space-y-4 cram-workspace" id="last-day">
      <div className="cram-intro">
        <div>
          <span className="cram-eyebrow">
            <Moon size={15} aria-hidden="true" /> One-night revision
          </span>
          <h2>Last-day exam prep</h2>
          <p>
            Turn your PYQs, class notes and faculty tips into a focused plan for
            tomorrow. Study what matters first, with evidence.
          </p>
        </div>
        <div className="cram-steps" aria-label="Revision workflow">
          <span>
            <b>01</b> Add materials
          </span>
          <span>
            <b>02</b> Rank questions
          </span>
          <span>
            <b>03</b> Study & recall
          </span>
        </div>
      </div>
      <form
        className="space-y-3 cram-subject-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = new FormData(form);
          wait(true);
          fail("");
          try {
            const saved = await api<Subject>(
              "/cram/subjects",
              "POST",
              { title: data.get("title"), syllabus: data.get("syllabus") },
              account.id,
            );
            setSubjects((items) => [...items, saved]);
            select(saved.id);
            form.reset();
          } catch (e) {
            fail(message(e));
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Subject name{" "}
          <input className="field" name="title" maxLength={70} required />
        </label>
        <label>
          Syllabus topics, one per line{" "}
          <textarea
            className="field"
            name="syllabus"
            maxLength={4000}
            rows={3}
          />
        </label>
        <button className="btn" disabled={busy}>
          Create private subject
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {!!subjects.length && (
        <label>
          Private subject{" "}
          <select
            className="field"
            value={selected}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Choose a subject</option>
            {subjects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {subject && (
        <SubjectWorkspace
          key={subject.id}
          subject={subject}
          accountId={account.id}
        />
      )}
    </section>
  );
}

function SubjectWorkspace({
  subject,
  accountId,
}: {
  subject: Subject;
  accountId: string;
}) {
  const path = "/cram/subjects/" + subject.id;
  const [documents, setDocuments] = useState<Document[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Study>();
  const [grade, setGrade] = useState<Grade>();
  const [preview, setPreview] = useState<Models["Citation"]>();
  const [notice, setNotice] = useState("");
  const [minutes, setMinutes] = useState(45);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [sourceVersion, bumpSource] = useState(0);
  const [uploadKind, setUploadKind] = useState("theory");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [libraryChoice, setLibraryChoice] = useState("");
  const [uploadProgress, setUploadProgress] = useState("");
  const [uploadWarnings, setUploadWarnings] = useState<string[]>([]);
  const [scanSuggestions, setScanSuggestions] = useState<ScanSuggestion[]>([]);
  const facultyKey = "cortex:faculty:" + accountId + ":" + subject.id;
  const [facultyIds, setFacultyIds] = useState<string[]>(() => {
    try {
      const raw: unknown = JSON.parse(
        window.localStorage.getItem(facultyKey) ?? "[]",
      );
      return Array.isArray(raw)
        ? raw
            .filter((item): item is string => typeof item === "string")
            .slice(0, 10)
        : [];
    } catch {
      return [];
    }
  });
  function facultySelection(ids: string[]) {
    const next = [...new Set(ids)].slice(0, 10);
    setFacultyIds(next);
    try {
      window.localStorage.setItem(facultyKey, JSON.stringify(next));
    } catch {
      /* selection remains usable this session */
    }
  }
  const selectedFaculty = facultyIds.filter((id) =>
    sources.some((source) => source.document_id === id),
  );
  async function refreshSources() {
    setSources(
      await api<Source[]>(path + "/sources", "GET", undefined, accountId),
    );
    bumpSource((value) => value + 1);
  }
  async function attachDocument(id: string, kind: string, year: number | null) {
    await api(
      path + "/sources",
      "POST",
      {
        document_id: id,
        kind: kind === "pyq" ? "pyq" : "theory",
        paper_year: kind === "pyq" ? year : null,
      },
      accountId,
    );
  }
  async function saveTextSource(
    name: string,
    text: string,
    kind: string,
    year: number | null = null,
  ) {
    const saved = await api<Document>(
      "/documents/text",
      "POST",
      { name, text },
      accountId,
    );
    setDocuments((items) => [...items, saved]);
    await attachDocument(saved.id, kind, year);
    if (kind === "faculty") facultySelection([...facultyIds, saved.id]);
    await refreshSources();
  }
  useEffect(() => {
    let active = true;
    void Promise.all([
      api<Document[]>("/documents", "GET", undefined, accountId),
      api<Source[]>(path + "/sources", "GET", undefined, accountId),
      api<Evidence[]>(path + "/evidence", "GET", undefined, accountId),
    ])
      .then(([docs, files, attempts]) => {
        if (!active) return;
        setDocuments(docs);
        setSources(files);
        setEvidence(attempts);
      })
      .catch((e) => {
        if (active) fail(message(e));
      });
    return () => {
      active = false;
    };
  }, [path, accountId]);

  async function act(task: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await task();
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
      setUploadProgress("");
    }
  }
  function search(topic: string) {
    setQuery(topic);
    void act(async () => {
      setResult(undefined);
      setGrade(undefined);
      setResult(
        await api<Study>(path + "/study", "POST", { topic }, accountId),
      );
    });
  }
  const topics = [
    ...new Set(
      (subject.syllabus ?? "")
        .split("\n")
        .map((item) => item.trim())
        .filter((item) => item.length >= 2 && item.length <= 160),
    ),
  ];
  const weak = evidence
    .filter((item) => !item.latest_correct)
    .sort((a, b) => a.correct / a.attempted - b.correct / b.attempted);
  const untested = topics.filter(
    (topic) => !evidence.some((item) => item.topic === topic.toLowerCase()),
  );
  const priorities = [
    ...weak.map((item) => item.topic),
    ...untested,
    ...evidence.filter((item) => item.latest_correct).map((item) => item.topic),
  ].slice(0, 3);

  return (
    <div className="space-y-5">
      <details className="cram-materials" open>
        <summary>
          <span>
            <Layers size={18} aria-hidden="true" /> Manage theory notes and
            question papers
          </span>
          <span className="cram-count">{sources.length} attached</span>
        </summary>
        <p className="night-help">
          Add notes, past papers or faculty questions. Text-based PDFs up to 50
          MB and 120 pages each are supported; large files are read on your
          device. Your private library supports up to 30 documents, 1,200 pages
          and 12 MB of extracted text.
        </p>
        <form
          className="my-3 space-y-3 cram-upload-form"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            const files = pendingFiles;
            const chosen = libraryChoice;
            const kind = String(data.get("kind") ?? "theory");
            const year = data.get("year") ? Number(data.get("year")) : null;
            setNotice("");
            void act(async () => {
              const added: string[] = [];
              const attached: string[] = [];
              const errors: string[] = [];
              const failed: File[] = [];
              const warnings: string[] = [];
              const scans: ScanSuggestion[] = [];
              function prepareScan(file: File, pages: number[]) {
                const years = [
                  ...new Set(file.name.match(/(?:19|20)\d{2}/g) ?? []),
                ];
                // OCR has an explicit four-page selection limit. Retain every
                // original page number in a separate selectable batch.
                for (let start = 0; start < pages.length; start += 4) {
                  scans.push({
                    file,
                    pages: pages.slice(start, start + 4),
                    kind:
                      kind === "faculty" || kind === "pyq" ? kind : "theory",
                    year:
                      year ?? (years.length === 1 ? Number(years[0]) : null),
                  });
                }
              }
              setUploadWarnings([]);
              if (!files.length && !chosen)
                throw new ApiError(422, "Upload or choose a PDF.");
              for (const file of files) {
                try {
                  const result = await importPDF(file, accountId, (step) =>
                    setUploadProgress(`${file.name}: ${step}`),
                  );
                  const saved = result.document;
                  if (result.emptyPages.length) {
                    warnings.push(
                      `${file.name}: pages ${result.emptyPages.join(", ")} have no text. Prepare them in the recognition panel below.`,
                    );
                    prepareScan(file, result.emptyPages);
                  }
                  setDocuments((items) => [...items, saved]);
                  try {
                    const years = [
                      ...new Set(file.name.match(/(?:19|20)\d{2}/g) ?? []),
                    ];
                    const inferred =
                      years.length === 1 ? Number(years[0]) : null;
                    await attachDocument(saved.id, kind, year ?? inferred);
                    added.push(file.name);
                    attached.push(saved.id);
                  } catch (error) {
                    errors.push(
                      file.name +
                        ": uploaded to library, but not attached. Select it from the library to retry. " +
                        message(error),
                    );
                  }
                } catch (error) {
                  if (error instanceof ImageOnlyPdfError) {
                    warnings.push(
                      `${file.name}: all ${error.pages.length} pages are image-only. No text was saved. Prepare a batch below, then confirm consent to recognize it.`,
                    );
                    prepareScan(file, error.pages);
                  } else {
                    errors.push(file.name + ": " + message(error));
                    failed.push(file);
                  }
                }
              }
              if (chosen) {
                try {
                  await attachDocument(chosen, kind, year);
                  setLibraryChoice("");
                  attached.push(chosen);
                  added.push(
                    documents.find((doc) => doc.id === chosen)?.name ??
                      "Library PDF",
                  );
                } catch (error) {
                  errors.push("Library document: " + message(error));
                }
              }
              if (attached.length) {
                facultySelection(
                  kind === "faculty"
                    ? [...facultyIds, ...attached]
                    : facultyIds.filter((id) => !attached.includes(id)),
                );
                await refreshSources();
              }
              const picker =
                form.querySelector<HTMLInputElement>('input[name="pdf"]');
              if (picker) picker.value = "";
              setPendingFiles(failed);
              setUploadProgress("");
              setUploadWarnings(warnings);
              // Do not discard unprocessed scan batches when another upload
              // happens. De-duplicate a retry of the same in-memory file.
              setScanSuggestions((previous) => [
                ...previous.filter(
                  (item) =>
                    !scans.some(
                      (scan) =>
                        scan.file === item.file &&
                        scan.kind === item.kind &&
                        scan.year === item.year &&
                        scan.pages.join(",") === item.pages.join(","),
                    ),
                ),
                ...scans,
              ]);
              if (added.length)
                setNotice(
                  added.length +
                    " source" +
                    (added.length === 1 ? "" : "s") +
                    " attached: " +
                    added.join(", "),
                );
              if (errors.length) fail(errors.join("\n"));
            });
          }}
        >
          <label>
            Source type
            <select
              className="field"
              name="kind"
              aria-label="Source type"
              value={uploadKind}
              onChange={(event) => setUploadKind(event.target.value)}
              disabled={busy}
            >
              <option value="theory">Theory notes</option>
              <option value="pyq">Previous-year paper</option>
              <option value="faculty">Faculty important questions</option>
            </select>
          </label>
          {uploadKind === "pyq" && (
            <label>
              Paper year, if known{" "}
              <input
                className="field"
                name="year"
                type="number"
                min={1900}
                max={2100}
                disabled={busy}
              />
            </label>
          )}
          <label className="cram-drop">
            <span>
              <Upload size={20} aria-hidden="true" /> Upload PDF
            </span>
            <input
              className="field min-w-0"
              type="file"
              name="pdf"
              aria-label="Upload PDF"
              multiple
              accept="application/pdf,.pdf"
              disabled={busy}
              onChange={(event) =>
                setPendingFiles(Array.from(event.target.files ?? []))
              }
            />
            <small>
              Choose several PDFs together. Selectable text is extracted page by
              page.
            </small>
          </label>
          {!!pendingFiles.length && (
            <ul className="cram-upload-queue" aria-label="Selected PDFs">
              {pendingFiles.map((file, index) => (
                <li key={file.name + index}>
                  <span>{file.name}</span>
                  <small>{(file.size / 1_000_000).toFixed(1)} MB</small>
                  <button
                    type="button"
                    className="link"
                    disabled={busy}
                    aria-label={"Remove " + file.name}
                    onClick={() =>
                      setPendingFiles((items) =>
                        items.filter((_, i) => index !== i),
                      )
                    }
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label>
            Or choose a PDF from your library
            <select
              className="field"
              name="document"
              aria-label="Or choose a PDF from your library"
              value={libraryChoice}
              onChange={(event) => setLibraryChoice(event.target.value)}
              disabled={busy}
            >
              <option value="">Choose a PDF</option>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn"
            disabled={busy || (!pendingFiles.length && !libraryChoice)}
          >
            {busy ? "Working…" : "Add source"}
          </button>
          {uploadProgress && (
            <p className="cram-upload-status" role="status">
              {uploadProgress}
            </p>
          )}
          {!!uploadWarnings.length && (
            <ul
              className="cram-upload-status"
              aria-label="PDF pages needing review"
            >
              {uploadWarnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
        </form>
        <VisualImport
          accountId={accountId}
          disabled={busy}
          suggestions={scanSuggestions}
          onSave={saveTextSource}
        />
        <details className="cram-transcript">
          <summary>Paste notes / handwritten transcription</summary>
          <p className="night-help">
            For scanned or handwritten pages, paste a transcript you have
            reviewed. This manual option remains available even when automatic
            recognition is unavailable.
          </p>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              setNotice("");
              void act(async () => {
                await saveTextSource(
                  String(data.get("name")).trim(),
                  String(data.get("transcript")).trim(),
                  String(data.get("kind")),
                );
                form.reset();
                setNotice("Reviewed text attached to this subject.");
              });
            }}
          >
            <label>
              Notes title{" "}
              <input
                className="field"
                name="name"
                required
                maxLength={100}
                placeholder="Unit 2 handwritten notes"
              />
            </label>
            <label>
              Reviewed transcript{" "}
              <textarea
                className="field"
                name="transcript"
                rows={5}
                required
                minLength={2}
                maxLength={12000}
                placeholder="Paste your corrected transcription here…"
              />
            </label>
            <label>
              Text source type{" "}
              <select
                className="field"
                name="kind"
                aria-label="Text source type"
              >
                <option value="theory">Theory notes</option>
                <option value="faculty">Faculty important questions</option>
              </select>
            </label>
            <button type="submit" className="btn secondary" disabled={busy}>
              Save reviewed text
            </button>
          </form>
        </details>
        {!!sources.length && (
          <div className="cram-source-stack">
            <p className="night-help">
              Mark a source as faculty-important to prioritize its questions
              without counting it as a previous-year paper. Labels are
              remembered in this browser.
            </p>
            <ul className="cram-source-list">
              {sources.map((source) => (
                <li key={source.document_id}>
                  <div className="cram-source-line">
                    <FileText size={18} aria-hidden="true" />
                    <div>
                      <strong>{source.name}</strong>
                      <small>
                        {selectedFaculty.includes(source.document_id)
                          ? "Faculty important questions"
                          : source.kind === "pyq"
                            ? "Previous-year paper"
                            : "Theory notes"}
                        {source.paper_year &&
                        !selectedFaculty.includes(source.document_id)
                          ? " · " + source.paper_year
                          : ""}
                      </small>
                    </div>
                    <label className="cram-faculty-check">
                      <input
                        type="checkbox"
                        aria-label={"Faculty important: " + source.name}
                        checked={selectedFaculty.includes(source.document_id)}
                        disabled={busy}
                        onChange={(event) =>
                          facultySelection(
                            event.target.checked
                              ? [...facultyIds, source.document_id]
                              : facultyIds.filter(
                                  (id) => id !== source.document_id,
                                ),
                          )
                        }
                      />{" "}
                      Faculty
                    </label>
                  </div>
                  {source.kind === "pyq" && (
                    <details className="my-2">
                      <summary>Preview and tag a question</summary>
                      <form
                        className="space-y-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const form = new FormData(event.currentTarget);
                          const page = Number(form.get("page"));
                          const doc = source.document_id;
                          const button = (event.nativeEvent as SubmitEvent)
                            .submitter;
                          setNotice("");
                          void act(async () => {
                            if (button?.getAttribute("value") === "preview") {
                              setPreview(
                                await api<Models["Citation"]>(
                                  "/documents/" + doc + "/pages/" + page,
                                  "GET",
                                  undefined,
                                  accountId,
                                ),
                              );
                              return;
                            }
                            await api<void>(
                              path +
                                "/sources/" +
                                doc +
                                "/pages/" +
                                page +
                                "/question",
                              "PUT",
                              {
                                question: String(
                                  form.get("question") ?? "",
                                ).trim(),
                                marks: form.get("marks")
                                  ? Number(form.get("marks"))
                                  : null,
                              },
                              accountId,
                            );
                            bumpSource((value) => value + 1);
                            setNotice(
                              "Question saved. Rank questions again or run a topic search to include it.",
                            );
                          });
                        }}
                      >
                        <label>
                          Paper page{" "}
                          <input
                            className="field"
                            type="number"
                            name="page"
                            min={1}
                            max={30}
                            defaultValue={1}
                            required
                          />
                        </label>
                        <button
                          className="btn secondary"
                          value="preview"
                          disabled={busy}
                        >
                          Preview page text
                        </button>
                        {preview?.document_id === source.document_id && (
                          <div>
                            <p>Extracted text · page {preview.page}</p>
                            <p className="max-h-64 overflow-auto whitespace-pre-wrap break-words">
                              {preview.excerpt || "No text on this page."}
                            </p>
                          </div>
                        )}
                        <label>
                          Question as printed{" "}
                          <textarea
                            className="field"
                            name="question"
                            maxLength={700}
                          />
                        </label>
                        <label>
                          Marks, if known{" "}
                          <input
                            className="field"
                            type="number"
                            name="marks"
                            min={1}
                            max={100}
                          />
                        </label>
                        <button className="btn" disabled={busy}>
                          Save question for this page
                        </button>
                        <p>
                          Saving again replaces your previous tag for the same
                          page.
                        </p>
                      </form>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </details>
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p role="alert" className="cram-errors">
          {error}
        </p>
      )}
      <section id="personal-revision-sheet" className="space-y-2">
        <h3>{subject.title} revision sheet</h3>
        <NightExam
          path={path}
          accountId={accountId}
          facultyIds={selectedFaculty}
          sourceCount={sources.length}
          theoryCount={
            sources.filter(
              (source) =>
                source.kind === "theory" &&
                !selectedFaculty.includes(source.document_id),
            ).length
          }
          paperCount={
            sources.filter(
              (source) =>
                source.kind === "pyq" &&
                !selectedFaculty.includes(source.document_id),
            ).length
          }
          minutes={minutes}
          onMinutes={setMinutes}
          onSearch={(topic) => {
            search(topic.slice(0, 160));
            requestAnimationFrame(() =>
              document
                .getElementById("cram-topic-lookup")
                ?.scrollIntoView({ block: "start", behavior: "instant" }),
            );
          }}
          onSaveFaculty={(questions) =>
            saveTextSource(
              "Faculty questions – " +
                new Date().toISOString().slice(0, 16).replace("T", " "),
              questions,
              "faculty",
            )
          }
          sourceRevision={JSON.stringify([sources, sourceVersion])}
        />
        <div className="cram-recall-evidence">
          <div className="night-ranking-title">
            <strong>
              <CheckCircle2 size={16} aria-hidden="true" /> Your recall progress
            </strong>
            <small>Based on answered practice prompts</small>
          </div>

          {priorities.length > 0 && (
            <ol className="list-decimal pl-5">
              {priorities.map((topic) => (
                <li key={topic}>
                  {topic} ·{" "}
                  {Math.max(
                    1,
                    Math.floor(
                      Math.min(720, Math.max(5, minutes)) / priorities.length,
                    ),
                  )}{" "}
                  min{" "}
                  <button
                    className="link cram-print-control"
                    disabled={busy || !sources.length}
                    onClick={() => search(topic)}
                  >
                    Review
                  </button>
                </li>
              ))}
            </ol>
          )}
          <p>
            <strong>Needs review</strong>{" "}
            {weak
              .map(
                (item) =>
                  item.topic +
                  " (" +
                  item.correct +
                  "/" +
                  item.attempted +
                  " correct)",
              )
              .join(", ") || "No missed latest answers recorded."}
          </p>
          <p>
            <strong>Improved</strong>{" "}
            {evidence
              .filter((item) => !item.first_correct && item.latest_correct)
              .map((item) => item.topic)
              .join(", ") || "No missed-to-correct attempts recorded yet."}
          </p>
          <p>
            <strong>Untested syllabus topics</strong>{" "}
            {untested.join(", ") ||
              (topics.length
                ? "All listed topics have an attempt."
                : "Add a syllabus when creating a subject to track untested topics.")}
          </p>
          {weak.slice(0, 3).map(
            ({ topic, reminder }) =>
              reminder && (
                <p key={topic} className="break-words">
                  <strong>{topic}</strong> {reminder.excerpt} ({reminder.name},
                  p. {reminder.page})
                </p>
              ),
          )}
          {!weak.length && result?.theory[0] && (
            <p>
              <strong>Current topic reminder</strong> {result.theory[0].excerpt}{" "}
              ({result.theory[0].name}, p. {result.theory[0].page})
            </p>
          )}
        </div>
        <button
          className="btn cram-print-control"
          onClick={() => window.print()}
        >
          Print revision sheet
        </button>
      </section>
      <form
        className="space-y-3 cram-lookup"
        id="cram-topic-lookup"
        onSubmit={(e) => {
          e.preventDefault();
          search(query);
        }}
      >
        <label>
          Ask your notes or look up a topic{" "}
          <input
            className="field"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            minLength={2}
            maxLength={160}
            required
          />
        </label>
        <button className="btn" disabled={busy || !sources.length}>
          Find notes and questions
        </button>
      </form>
      {!sources.length && (
        <p>Add a theory PDF or a previous-year paper to start.</p>
      )}
      {busy && <p role="status">Working on your study request…</p>}
      {result && (
        <div className="space-y-4">
          {result.practice && (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                const answer = new FormData(e.currentTarget).get("answer");
                const prompt = result.practice;
                if (!prompt) return;
                void act(async () => {
                  setGrade(
                    await api<Grade>(
                      path + "/practice/" + prompt.id,
                      "POST",
                      { answer },
                      accountId,
                    ),
                  );
                  setEvidence(
                    await api<Evidence[]>(
                      path + "/evidence",
                      "GET",
                      undefined,
                      accountId,
                    ),
                  );
                });
              }}
            >
              <h3>Generated recall practice</h3>
              <p>{result.practice.question}</p>
              {!grade && (
                <>
                  <label>
                    Missing term{" "}
                    <input
                      className="field"
                      name="answer"
                      maxLength={160}
                      required
                    />
                  </label>
                  <button className="btn" disabled={busy}>
                    Check answer
                  </button>
                </>
              )}
              {grade && (
                <p role="status">
                  {grade.correct ? "Correct" : "Review this term"} ·{" "}
                  {grade.answer} ({grade.source.name}, p. {grade.source.page})
                </p>
              )}
            </form>
          )}
          <h3>Previous-year questions</h3>
          <Passages
            hits={result.questions}
            empty="No matching numbered questions were found in your papers."
          />
          <h3>From your notes</h3>
          <Passages
            hits={result.theory}
            empty="No matching passages were found in your theory notes."
          />
        </div>
      )}
    </div>
  );
}

function Passages({ hits, empty }: { hits: Hit[]; empty: string }) {
  if (!hits.length) return <p>{empty}</p>;
  return (
    <ul className="space-y-3">
      {hits.map((hit, index) => (
        <li key={hit.document_id + ":" + hit.page + ":" + index}>
          <details>
            <summary>
              {hit.name} · p. {hit.page}
              {hit.paper_year ? " · " + hit.paper_year : ""}
              {hit.marks ? " · " + hit.marks + " marks" : ""}
            </summary>
            <p className="break-words">{hit.excerpt}</p>
          </details>
        </li>
      ))}
    </ul>
  );
}
