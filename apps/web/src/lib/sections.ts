export const sections = {
  workspace: ["Workspace", "Your study desk"],
  learn: ["Learn", "Read a sample lesson and try a question."],
  live: [
    "Live studio",
    "Review visual frames and search private documents. Voice availability depends on provider configuration.",
  ],
  knowledge: ["Knowledge", "Explore prerequisite links in the course graph."],
  exam: [
    "Exam",
    "Preview study plans, practice quizzes and review course-based viva prompts.",
  ],
  lab: [
    "AI Laboratory",
    "Run search algorithms, compare traces and inspect logic proofs.",
  ],
  evaluation: [
    "Evaluation",
    "Check assistant routing, usage and response times.",
  ],
  rooms: [
    "Study rooms",
    "Join private discussions, edit shared boards and start direct audio.",
  ],
  settings: [
    "Settings",
    "Interface translations are previews. Untranslated labels stay in English.",
  ],
};
export type Id = keyof typeof sections;
export const ids = Object.keys(sections) as Id[];
