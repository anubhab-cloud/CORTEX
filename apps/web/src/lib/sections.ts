export const sections = {
  workspace: ["Workspace", "Your study desk"],
  learn: ["Learn", "Read a sample lesson and try a question."],
  live: [
    "Live studio",
    "Voice sessions, visual explanations and translated captions are planned. Your microphone is off.",
  ],
  knowledge: [
    "Knowledge",
    "No documents yet. A source library and topic graph are planned.",
  ],
  exam: [
    "Exam",
    "No scheduled exams. Study plans, quizzes and viva practice are planned.",
  ],
  lab: [
    "AI Laboratory",
    "Compare search methods, follow proofs and inspect plans. Algorithm execution is planned.",
  ],
  evaluation: [
    "Evaluation",
    "No benchmark runs yet. Results will include evidence, sample sizes and limitations.",
  ],
  rooms: [
    "Study rooms",
    "No rooms available. Invites and collaborative sessions are planned.",
  ],
  settings: [
    "Settings",
    "Interface translations are previews. Untranslated labels stay in English.",
  ],
};
export type Id = keyof typeof sections;
export const ids = Object.keys(sections) as Id[];
