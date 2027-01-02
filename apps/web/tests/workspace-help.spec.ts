import { test, expect } from "@playwright/test";
import { workspaceHelp } from "../src/lib/workspace-help";

test("workspace help routes distinct navigation questions without provider calls", () => {
  const questions: [string, string, string][] = [
    ["BFS कहाँ कैसे करता है", "/lab", "frontier"],
    ["BFS kahan karu", "/lab", "frontier"],
    ["Where do I run A*?", "/lab", "replay"],
    ["How can I upload a PDF?", "/exam#last-day", "source type"],
    ["पीडीएफ कैसे अपलोड करें", "/exam#last-day", "source type"],
    [
      "Where can I scan handwritten PDF?",
      "/exam",
      "OCR-provider consent",
    ],
    ["How can I generate handwritten notes?", "/exam#last-day", "Print notes"],
    [
      "How do I print my answer or save as PDF?",
      "/exam#last-day",
      "handwriting font",
    ],
    ["How do I create a study room?", "/rooms", "invitation ticket"],
    ["Can I use video call in study rooms?", "/rooms", "not available"],
    ["How do I change my avatar?", "/settings", "profile picture"],
    ["How do I rate the answer?", "/assistant", "feedback"],
    ["Where can I rank PYQs?", "/exam#last-day", "theory evidence"],
    [
      "Where do I find topic prerequisites?",
      "/knowledge",
      "prerequisite links",
    ],
    ["How do I switch dark mode?", "/settings", "Snow toggle"],
    ["How do I see citations?", "/assistant", "source references"],
    ["What is CORTEX?", "/workspace", "Lessons, Knowledge map"],
  ];
  for (const [query, path, detail] of questions) {
    const answer = workspaceHelp(query);
    expect(answer?.link?.[1], query).toBe(path);
    expect(answer?.text, query).toContain(detail);
  }
  expect(workspaceHelp("Explain BFS")).toBeUndefined();
  expect(workspaceHelp("What is breadth-first search?")).toBeUndefined();
  expect(workspaceHelp("Solve this practice exam question")).toBeUndefined();
  expect(workspaceHelp("What is the capital of India?")).toBeUndefined();
  expect(workspaceHelp("Find another student's profile")?.text).toContain(
    "cannot look up private records",
  );
  expect(
    workspaceHelp("Where is the teleport button on CORTEX?")?.text,
  ).toContain("haven't identified");
});
