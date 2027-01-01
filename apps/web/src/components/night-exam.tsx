"use client";

import { useState, useRef } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Clock,
  FileText,
  ListChecks,
  Moon,
  Printer,
} from "lucide-react";
import { api, message, type Models } from "@/lib/api";
import { receive } from "@/lib/stream";
import { HandwritingPreview } from "./handwriting-tools";
import { GuideAssistantLink } from "./assistant";

type Citation = {
  document_id: string;
  name: string;
  page: number;
  excerpt: string;
  paper_year?: number | null;
  marks?: number | null;
};

type RankItem = {
  question: string;
  topic: string;
  priority: "high" | "medium" | "review";
  paper_count: number;
  years: number[];
  faculty: boolean;
  minutes: number;
  reason: string;
  sources: Citation[];
};

type Plan = {
  items: RankItem[];
  summary: string;
  minutes: number;
  paper_count: number;
};

type AnswerMode = "quick" | "5-mark" | "10-mark" | "revision-notes";
type ExamAnswer = {
  question: string;
  mode: AnswerMode;
  status: "grounded" | "insufficient" | "assistant";
  courseSources?: Models["Source"][];
  sections: { heading: string; text: string }[];
  sources: Citation[];
  model_mode: string;
  disclaimer: string;
};

const formats: { value: AnswerMode; label: string }[] = [
  { value: "quick", label: "Quick answer" },
  { value: "5-mark", label: "5 marks" },
  { value: "10-mark", label: "10 marks" },
  { value: "revision-notes", label: "Revision notes" },
];
const priorityLabel = {
  high: "Study first",
  medium: "Then study",
  review: "Review if time",
};

export function NightExam({
  path,
  accountId,
  facultyIds,
  sourceCount,
  theoryCount,
  paperCount,
  minutes,
  onMinutes,
  onSearch,
  onSaveFaculty,
  sourceRevision,
}: {
  path: string;
  accountId: string;
  facultyIds: string[];
  sourceCount: number;
  theoryCount: number;
  paperCount: number;
  minutes: number;
  onMinutes: (minutes: number) => void;
  onSearch: (question: string) => void;
  onSaveFaculty: (questions: string) => Promise<void>;
  sourceRevision: string;
}) {
  const [facultyQuestions, setFacultyQuestions] = useState("");
  const [plan, setPlan] = useState<Plan>();
  const [planRevision, setPlanRevision] = useState("");
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<AnswerMode>("5-mark");
  const [answers, setAnswers] = useState<ExamAnswer[]>([]);
  const [handwrittenStyle, setHandwrittenStyle] = useState(true);
  const [requested, setRequested] = useState("");
  const [busy, setBusy] = useState<
    "rank" | "answer" | "save" | "assistant" | null
  >(null);
  const [error, fail] = useState("");
  const [status, setStatus] = useState("");
  const answerPanel = useRef<HTMLFormElement>(null);
  const canRank = sourceCount > 0 || facultyQuestions.trim().length > 0;
  const revision = JSON.stringify([
    minutes,
    facultyIds,
    facultyQuestions.trim(),
    sourceRevision,
  ]);
  const stalePlan = !!plan && revision !== planRevision;

  async function run(
    task: () => Promise<void>,
    kind: NonNullable<typeof busy>,
  ) {
    setBusy(kind);
    fail("");
    setStatus("");
    try {
      await task();
    } catch (error) {
      fail(message(error));
    } finally {
      setBusy(null);
    }
  }

  function getAnswer(text: string, format: AnswerMode, focus = false) {
    const clean = text.trim();
    if (clean.length < 2 || !sourceCount || busy) return;
    setQuestion(clean);
    setMode(format);
    setRequested(clean);
    if (focus) {
      requestAnimationFrame(() => {
        answerPanel.current?.scrollIntoView({
          block: "start",
          behavior: "instant",
        });
        answerPanel.current?.focus({ preventScroll: true });
      });
    }
    void run(async () => {
      const result = await api<ExamAnswer>(
        path + "/answer",
        "POST",
        { question: clean, mode: format, faculty_document_ids: facultyIds },
        accountId,
      );
      setAnswers((old) =>
        [
          result,
          ...old.filter(
            (item) =>
              item.status === "assistant" ||
              item.question !== result.question ||
              item.mode !== result.mode,
          ),
        ].slice(0, 12),
      );
      setStatus(
        result.status === "grounded"
          ? "Answer ready. You can print your revision sheet."
          : "Not enough matching answer evidence. Add theory notes, or review this question in Study Assistant.",
      );
    }, "answer");
  }

  function askCortex() {
    const clean = question.trim();
    if (clean.length < 2 || busy) return;
    setRequested(clean);
    void run(async () => {
      // A new, private account-owned conversation carries only this question.
      // The existing General AI policy checks access and free-provider quotas.
      const thread = await api<Models["Thread"]>(
        "/conversations",
        "POST",
        { title: "Exam question" },
        accountId,
      );
      const rid = crypto.randomUUID();
      const format = mode;
      let body = "";
      let answerMode = "";
      let completed = false;
      let unavailable = false;
      await receive(
        {
          conversation_id: thread.id,
          request_id: rid,
          question: clean,
          language: "auto",
          page: "assistant",
          general_ai: true,
          use_ai: false,
          advanced: false,
        },
        accountId,
        AbortSignal.timeout(150000),
        (event) => {
          if (event.kind === "answer.delta") {
            body += String(event.payload.delta ?? "");
            if (
              /unavailable|limit reached|private content blocked|insufficient evidence/i.test(
                event.summary,
              )
            )
              unavailable = true;
          }
          if (event.status === "completed") {
            completed = true;
            answerMode = String(event.payload.mode ?? "");
          }
        },
      );
      if (
        !completed ||
        !body.trim() ||
        unavailable ||
        /^(?:no relevant approved source|no usable approved passage|no matching approved|no course (?:source|passage))/i.test(
          body.trim(),
        )
      ) {
        fail(
          body ||
            "Cortex could not complete this answer. Try again or attach matching notes.",
        );
        return;
      }
      const general = answerMode === "General AI — not course verified";
      let courseSources: Models["Source"][] = [];
      if (!general) {
        // Fetch only actual course citations attached to this run. Never invent
        // citations or confuse course evidence with the student's uploaded notes.
        const history = await api<Models["History"]>(
          "/conversations/" + thread.id,
          "GET",
          undefined,
          accountId,
        );
        const reply = history.messages.find(
          (item) => item.run_id === rid && item.role === "assistant",
        );
        courseSources =
          reply?.components.flatMap((block) =>
            block.type === "sources" ? block.sources : [],
          ) ?? [];
      }
      const label = general
        ? answerMode
        : courseSources.length
          ? "Cortex · course sources"
          : "Cortex · not course verified";
      const result: ExamAnswer = {
        question: clean,
        mode: format,
        status: "assistant",
        sections: [{ heading: "Cortex explanation", text: body }],
        sources: [],
        courseSources,
        model_mode: label,
        disclaimer:
          general || !courseSources.length
            ? "AI explanation, not verified against your course or uploaded notes. Check important facts. Selected mark format is a study target, not a grading guarantee."
            : "Course evidence shown below. This answer did not use your uploaded notes.",
      };
      setAnswers((old) =>
        [
          result,
          ...old.filter(
            (item) =>
              item.status !== "assistant" ||
              item.question !== clean ||
              item.mode !== format,
          ),
        ].slice(0, 12),
      );
      setStatus("Cortex explanation ready. You can print your revision sheet.");
    }, "assistant");
  }

  return (
    <div className="night-prep">
      <div className="night-status-row cram-print-control">
        <span>
          <Moon size={15} aria-hidden="true" /> Tonight’s focus
        </span>
        <span>
          <FileText size={15} aria-hidden="true" /> {sourceCount} sources ·{" "}
          {paperCount} PYQs
        </span>
      </div>
      <form
        className="night-plan-form cram-print-control"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            const result = await api<Plan>(
              path + "/priorities",
              "POST",
              {
                minutes,
                faculty_questions: facultyQuestions.trim(),
                faculty_document_ids: facultyIds,
              },
              accountId,
            );
            setPlan(result);
            setPlanRevision(revision);
            setStatus("Revision plan ready.");
          }, "rank");
        }}
      >
        <div className="night-form-header">
          <ListChecks size={22} aria-hidden="true" />
          <div>
            <strong>Build a study shortlist</strong>
            <p>
              Use repeated questions, paper evidence and your faculty’s tips.
            </p>
          </div>
        </div>
        <label htmlFor="night-minutes">Minutes available</label>
        <div className="night-time-options">
          {[30, 60, 120, 180].map((time) => (
            <button
              type="button"
              key={time}
              className="night-time"
              aria-pressed={time === minutes}
              onClick={() => onMinutes(time)}
              disabled={!!busy}
            >
              {time < 60 ? time + " min" : time / 60 + " hr"}
            </button>
          ))}
          <input
            id="night-minutes"
            aria-label="Minutes available"
            className="field"
            type="number"
            min={5}
            max={720}
            step={1}
            required
            value={minutes || ""}
            disabled={!!busy}
            onChange={(event) => onMinutes(event.target.valueAsNumber || 0)}
          />
        </div>
        <label htmlFor="night-faculty">
          Important questions from faculty{" "}
          <span className="night-optional">optional</span>
        </label>
        <textarea
          id="night-faculty"
          aria-label="Important questions from faculty"
          className="field"
          value={facultyQuestions}
          placeholder={
            "Explain deadlock prevention.\nCompare paging and segmentation."
          }
          rows={3}
          maxLength={12000}
          disabled={!!busy}
          onChange={(event) => setFacultyQuestions(event.target.value)}
        />
        <p className="night-help">
          One question per line. {facultyIds.length} faculty source
          {facultyIds.length === 1 ? "" : "s"} selected in materials. Pasted
          questions are not saved unless you choose to save them.
        </p>
        <div className="night-buttons">
          <button
            className="btn"
            disabled={
              !!busy ||
              !canRank ||
              minutes < 5 ||
              minutes > 720 ||
              !Number.isInteger(minutes)
            }
          >
            {busy === "rank" ? "Ranking questions…" : "Rank likely questions"}{" "}
            <ArrowUpRight size={15} aria-hidden="true" />
          </button>
          <button
            className="btn secondary"
            type="button"
            disabled={!!busy || !facultyQuestions.trim()}
            onClick={() => {
              void run(async () => {
                await onSaveFaculty(facultyQuestions.trim());
                setFacultyQuestions("");
                setStatus("Faculty list saved as a selected source.");
              }, "save");
            }}
          >
            {busy === "save" ? "Saving…" : "Save faculty list"}
          </button>
        </div>
        {!canRank && (
          <p className="night-help">
            Add previous-year papers or faculty questions above to start.
          </p>
        )}
      </form>

      {plan && (
        <div
          className="night-ranking"
          role="region"
          aria-label="Ranked study plan"
        >
          <div className="night-ranking-title">
            <div>
              <strong>Study in this order</strong>
              <p>
                {plan.paper_count} distinct paper
                {plan.paper_count === 1 ? "" : "s"} analyzed · {plan.minutes}{" "}
                min budget
              </p>
            </div>
            <Clock size={22} aria-hidden="true" />
          </div>
          <p className="night-summary">{plan.summary}</p>
          <p className="night-help">
            Study priorities, not guaranteed exam questions. Check the syllabus
            before skipping anything.
          </p>
          {stalePlan && (
            <p role="status" className="night-warning cram-print-control">
              Your material or time changed. Rank again to update this
              shortlist.
            </p>
          )}
          {!plan.items.length ? (
            <p>
              No usable questions were found. Try a selectable-text paper or
              paste faculty questions.
            </p>
          ) : (
            <ol className="night-ranked-list">
              {plan.items.map((item, index) => (
                <li key={index + ":" + item.question}>
                  <span className="night-rank-number" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="night-rank-body">
                    <div className="night-rank-meta">
                      <span
                        data-priority={item.priority}
                        className="night-badge"
                      >
                        {priorityLabel[item.priority]}
                      </span>
                      <span>{item.minutes} min</span>
                      {item.faculty && (
                        <span className="night-faculty-mark">Faculty tip</span>
                      )}
                    </div>
                    <strong className="night-question">{item.question}</strong>
                    {item.topic && item.topic !== item.question && (
                      <p className="night-topic">{item.topic}</p>
                    )}
                    <p>{item.reason}</p>
                    {item.paper_count > 0 && (
                      <p className="night-help">
                        {item.paper_count} distinct paper
                        {item.paper_count === 1 ? "" : "s"}
                        {item.years.length > 0
                          ? " · " + item.years.join(", ")
                          : ""}
                      </p>
                    )}
                    <CitationList sources={item.sources} />
                    <div className="night-buttons cram-print-control">
                      <button
                        type="button"
                        className="btn secondary"
                        disabled={!!busy || !sourceCount}
                        onClick={() => getAnswer(item.question, mode, true)}
                      >
                        Get answer <ArrowUpRight size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="link"
                        disabled={!!busy || !sourceCount}
                        onClick={() => onSearch(item.topic || item.question)}
                      >
                        Recall practice
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      <form
        ref={answerPanel}
        tabIndex={-1}
        aria-label="Exam-ready answer form"
        className="night-answer-form cram-print-control"
        onSubmit={(event) => {
          event.preventDefault();
          getAnswer(question, mode);
        }}
      >
        <div className="night-form-header">
          <BookOpen size={22} aria-hidden="true" />
          <div>
            <strong>Exam-ready answer</strong>
            <p>
              Ask a topic or solve a question using your attached notes. Choose
              the detail you need.
            </p>
          </div>
        </div>
        <label htmlFor="night-question">Question or topic</label>
        <textarea
          id="night-question"
          className="field"
          placeholder="Explain breadth-first search with an example…"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          minLength={2}
          maxLength={700}
          rows={2}
          required
          disabled={!!busy}
        />
        <div className="night-format-options" aria-label="Answer format">
          {formats.map((format) => (
            <button
              key={format.value}
              type="button"
              className="night-time"
              aria-pressed={mode === format.value}
              onClick={() => setMode(format.value)}
              disabled={!!busy}
            >
              {format.label}
            </button>
          ))}
        </div>
        <button
          className="btn"
          disabled={!!busy || !sourceCount || question.trim().length < 2}
        >
          {busy === "answer"
            ? "Finding source-backed answer…"
            : "Get exam-ready answer"}{" "}
          <ArrowUpRight size={15} aria-hidden="true" />
        </button>
        {!theoryCount && (
          <p className="night-help">
            {sourceCount
              ? "Question papers help rank likely questions, but they are not answer sources. Attach theory notes or a reviewed transcription for an evidence-backed answer."
              : "Attach notes first for an evidence-backed answer."}
          </p>
        )}
        {question.trim().length >= 2 && (
          <p className="night-help cram-print-control">
            <button
              type="button"
              className="btn secondary"
              onClick={askCortex}
              disabled={!!busy}
            >
              {busy === "assistant"
                ? "Asking Cortex…"
                : "Ask Cortex (course + General AI)"}
            </button>
            <span className="block">
              By clicking Ask Cortex, you allow your current question alone to
              be sent to Groq if course sources are missing. Do not include
              personal or confidential information. Uploaded notes are not sent.
            </span>
            <GuideAssistantLink
              text={question}
              onTransfer={() => {}}
              className="link"
              label="Review question in Study Assistant →"
            />{" "}
            Opens an editable draft, without attaching your notes or sending the
            question automatically.
          </p>
        )}
      </form>
      <HandwritingPreview accountId={accountId} />
      {(busy === "answer" || busy === "assistant") && (
        <p role="status" className="cram-print-control night-help">
          {busy === "assistant" ? "Asking Cortex about" : "Looking up"} “
          {requested}”…
        </p>
      )}
      {error && (
        <p role="alert" className="night-warning">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="night-help cram-print-control">
          {status}
        </p>
      )}
      {answers.length > 0 && (
        <div
          className="night-notebook"
          data-handwritten={handwrittenStyle}
          role="region"
          aria-label="Answer and revision notes"
        >
          <div className="night-ranking-title">
            <div>
              <strong>Your answer notes</strong>
              <p>
                Collected for this revision session · {answers.length} answer
                {answers.length === 1 ? "" : "s"}
              </p>
            </div>
            <div className="night-buttons cram-print-control">
              <label className="handwriting-print-toggle">
                <input
                  type="checkbox"
                  checked={handwrittenStyle}
                  onChange={(event) =>
                    setHandwrittenStyle(event.target.checked)
                  }
                />
                Handwritten-style notes
              </label>
              <small className="night-help">
                Local handwriting font · Print notes or save as PDF
              </small>
              <button
                className="btn secondary"
                type="button"
                onClick={async () => {
                  await document.fonts.ready;
                  document.documentElement.dataset.cortexPrint = "answers";
                  try {
                    window.print();
                  } finally {
                    delete document.documentElement.dataset.cortexPrint;
                  }
                }}
              >
                <Printer size={16} aria-hidden="true" /> Print notes
              </button>
            </div>
          </div>
          {answers.map((answer, index) => (
            <div
              key={
                answer.question +
                answer.mode +
                (answer.status === "assistant" ? "-assistant" : "")
              }
              className="night-note"
              data-format={answer.mode}
            >
              <div className="night-rank-meta">
                <span>
                  {formats.find((format) => format.value === answer.mode)
                    ?.label || answer.mode}
                </span>
                <span
                  className="night-badge"
                  data-priority={
                    answer.status === "grounded" ? "high" : "review"
                  }
                >
                  {answer.status === "grounded"
                    ? "Sources available"
                    : answer.status === "assistant"
                      ? answer.model_mode
                      : "Not enough evidence"}
                </span>
                <button
                  type="button"
                  className="link cram-print-control night-remove"
                  onClick={() =>
                    setAnswers((old) => old.filter((_, i) => i !== index))
                  }
                  aria-label={"Remove revision answer " + answer.question}
                >
                  Remove
                </button>
              </div>
              <strong className="night-question">{answer.question}</strong>
              <small className="night-help">
                {answer.model_mode.replaceAll("_", " ")}
              </small>
              {answer.sections.map((section, i) => (
                <div className="night-note-section" key={i}>
                  <strong>{section.heading}</strong>
                  <p>{section.text}</p>
                </div>
              ))}
              <p className="night-help">{answer.disclaimer}</p>
              <CitationList sources={answer.sources} />
              {!!answer.courseSources?.length && (
                <div className="night-citations">
                  <span>Course evidence</span>
                  <ol>
                    {answer.courseSources.map((source) => (
                      <li key={source.id}>
                        <strong>
                          {source.title} · {source.section}
                        </strong>
                        <p>{source.excerpt}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CitationList({ sources }: { sources: Citation[] }) {
  if (!sources.length) return null;
  return (
    <div className="night-citations">
      <span>Evidence</span>
      {sources.map((source, index) => (
        <details key={source.document_id + ":" + source.page + ":" + index}>
          <summary>
            {source.name} · p. {source.page}
            {source.paper_year ? " · " + source.paper_year : ""}
            {source.marks ? " · " + source.marks + " marks" : ""}
          </summary>
          <p>{source.excerpt}</p>
        </details>
      ))}
    </div>
  );
}
