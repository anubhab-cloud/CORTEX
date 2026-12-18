interface Payloads {
  text: { text: string };
  source_list: { sources: { title: string; page: number }[] };
  graph_trace: { nodes: string[]; edges: [string, string][]; visits: string[] };
  inference_proof: { conclusion: string; ruleIds: string[] };
  plan_preview: { sessions: { topic: string; minutes: number }[] };
  quiz: { question: string; choices: string[] };
  progress_summary: { completed: number; total: number };
  error: { code: string; message: string };
}
export type ResponseComponent = {
  [K in keyof Payloads]: {
    schema_version: 1;
    id: string;
    type: K;
    payload: Payloads[K];
  };
}[keyof Payloads];
export type SystemStatus = {
  application: "healthy";
  database: "connected" | "unavailable" | "unconfigured";
  ai: "unconfigured" | "disabled" | "configured";
};
export type FutureStudyArtifact =
  | ResponseComponent
  | {
      schema_version: 1;
      id: string;
      type: "whiteboard";
      payload: { title: string };
    };
