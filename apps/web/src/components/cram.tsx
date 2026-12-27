"use client";
import { useEffect, useState } from "react";
import { api, ApiError, base, message, type Models } from "@/lib/api";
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
        if (active) setSubjects(items);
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
    <section className="my-8 space-y-4" id="last-day">
      <h2>Last-day exam prep</h2>
      <p>
        Study from your own notes and previous-year question papers. Each
        subject and its study history are private.
      </p>
      <form
        className="space-y-3"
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
      <details>
        <summary>Manage theory notes and question papers</summary>
        <form
          className="my-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = new FormData(form);
            void act(async () => {
              let id = String(data.get("document") ?? "");
              const pdf = data.get("pdf");
              if (pdf instanceof File && pdf.size) {
                if (pdf.size > 2_000_000)
                  throw new ApiError(422, "The PDF exceeds 2 MB.");
                const response = await fetch(
                  base +
                    "/documents?name=" +
                    encodeURIComponent(pdf.name.slice(0, 100)),
                  {
                    credentials: "include",
                    method: "POST",
                    headers: {
                      "Content-Type": "application/pdf",
                      "X-Cortex": "web",
                      "X-Account": accountId,
                    },
                    body: pdf,
                    signal: AbortSignal.timeout(15000),
                  },
                );
                if (!response.ok)
                  throw new ApiError(
                    response.status,
                    "The PDF could not be uploaded. Check the document limit and make sure the PDF contains selectable text.",
                  );
                const saved: Document = await response.json();
                id = saved.id;
                setDocuments((items) => [...items, saved]);
              }
              if (!id) throw new ApiError(422, "Upload or choose a PDF.");
              await api(
                path + "/sources",
                "POST",
                {
                  document_id: id,
                  kind: data.get("kind"),
                  paper_year: data.get("year")
                    ? Number(data.get("year"))
                    : null,
                },
                accountId,
              );
              setSources(
                await api<Source[]>(
                  path + "/sources",
                  "GET",
                  undefined,
                  accountId,
                ),
              );
              form.reset();
            });
          }}
        >
          <label>
            Upload PDF{" "}
            <input
              className="field min-w-0"
              type="file"
              name="pdf"
              accept="application/pdf,.pdf"
            />
          </label>
          <label>
            Or choose a PDF from your library{" "}
            <select className="field" name="document">
              <option value="">Choose a PDF</option>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Source type{" "}
            <select className="field" name="kind">
              <option value="theory">Theory notes</option>
              <option value="pyq">Previous-year paper</option>
            </select>
          </label>
          <label>
            Paper year, if known{" "}
            <input
              className="field"
              name="year"
              type="number"
              min={1900}
              max={2100}
            />
          </label>
          <button className="btn" disabled={busy}>
            Add source
          </button>
        </form>
        <ul>
          {sources.map((source) => (
            <li key={source.document_id}>
              {source.name} ·{" "}
              {source.kind === "pyq" ? "Previous-year paper" : "Theory notes"}
              {source.paper_year ? " · " + source.paper_year : ""}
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
                            question: String(form.get("question") ?? "").trim(),
                            marks: form.get("marks")
                              ? Number(form.get("marks"))
                              : null,
                          },
                          accountId,
                        );
                        setNotice(
                          "Question saved. Run a topic search to include it.",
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
                      Saving again replaces your previous tag for the same page.
                    </p>
                  </form>
                </details>
              )}
            </li>
          ))}
        </ul>
      </details>
      {notice && <p role="status">{notice}</p>}
      <form
        className="space-y-3"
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
      {error && <p role="alert">{error}</p>}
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
      <section id="personal-revision-sheet" className="space-y-2">
        <h3>{subject.title} revision sheet</h3>
        <label className="cram-print-control">
          Minutes available{" "}
          <input
            className="field"
            type="number"
            min={5}
            max={720}
            value={minutes}
            onChange={(e) => setMinutes(e.target.valueAsNumber || 0)}
          />
        </label>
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
                <strong>{topic}</strong> {reminder.excerpt} ({reminder.name}, p.{" "}
                {reminder.page})
              </p>
            ),
        )}
        {!weak.length && result?.theory[0] && (
          <p>
            <strong>Current topic reminder</strong> {result.theory[0].excerpt} (
            {result.theory[0].name}, p. {result.theory[0].page})
          </p>
        )}
        <button
          className="btn cram-print-control"
          onClick={() => window.print()}
        >
          Print revision sheet
        </button>
      </section>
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
