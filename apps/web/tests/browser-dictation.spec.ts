import { test, expect } from "@playwright/test";

test("Nova browser dictation requires consent, appends editable text, cancels, and releases on close", async ({
  page,
}) => {
  await page.addInitScript(() => {
    class MockRecognition {
      static starts = 0;
      static aborted = 0;
      onstart: (() => void) | null = null;
      onresult: ((event: { results: unknown[] }) => void) | null = null;
      onerror: ((event: { error: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        MockRecognition.starts++;
        this.onstart?.();
        this.onresult?.({
          results: [
            { isFinal: false, 0: { transcript: "interim should not appear" } },
            { isFinal: true, 0: { transcript: "about courses" } },
          ],
        });
      }
      stop() {
        this.onend?.();
      }
      abort() {
        MockRecognition.aborted++;
      }
    }
    Object.defineProperty(window, "SpeechRecognition", {
      configurable: true,
      value: MockRecognition,
    });
    Object.defineProperty(window, "webkitSpeechRecognition", {
      configurable: true,
      value: MockRecognition,
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Open journey guide" }).click();
  const panel = page.getByRole("region", { name: "Chat with Lowkey" });
  const draft = panel.getByLabel("Ask Lowkey");
  const starts = () =>
    page.evaluate(
      () =>
        (window as unknown as { SpeechRecognition: { starts: number } })
          .SpeechRecognition.starts,
    );
  const aborted = () =>
    page.evaluate(
      () =>
        (window as unknown as { SpeechRecognition: { aborted: number } })
          .SpeechRecognition.aborted,
    );
  await draft.fill("Tell me");
  await panel.getByRole("button", { name: "Dictate question" }).click();
  await expect(panel).toContainText("may send audio to its speech provider");
  expect(await starts()).toBe(0);
  await panel.getByRole("button", { name: "Allow & start" }).click();
  await expect(panel).toContainText("Listening");
  await expect(panel.getByLabel("Recognition preview")).toContainText("interim should not appear");
  await expect(panel.getByLabel("90 second recording limit")).toBeVisible();
  expect(await starts()).toBe(1);
  await expect(draft).toHaveValue("Tell me");
  await panel.getByRole("button", { name: "Stop & add" }).click();
  await expect(draft).toHaveValue("Tell me about courses");
  await expect(panel.locator(".guide-question")).toHaveCount(0);
  await draft.fill("Edited draft");
  await panel.getByRole("button", { name: "Dictate question" }).click();
  await panel.getByRole("button", { name: "Cancel dictation" }).click();
  await expect(draft).toHaveValue("Edited draft");
  expect(await aborted()).toBe(1);
  await panel.getByRole("button", { name: "Dictate question" }).click();
  await panel.getByRole("button", { name: "Close journey guide" }).click();
  expect(await aborted()).toBe(2);
});

test("Nova read-aloud uses only an available device voice and is opt-in", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const state = { spoken: "", voice: "", calls: 0 };
    const remote = { name: "Remote voice", lang: "en-IN", localService: false };
    const local = { name: "Device voice", lang: "en-IN", localService: true };
    Object.defineProperty(window, "__testSpeech", { value: state });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      value: class {
        text: string;
        voice?: { name: string };
        lang = "";
        onend?: () => void;
        onerror?: () => void;
        constructor(text: string) {
          this.text = text;
        }
      },
    });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => [remote, local],
        addEventListener: () => {},
        removeEventListener: () => {},
        cancel: () => {},
        speak: (utterance: { text: string; voice: { name: string } }) => {
          state.spoken = utterance.text;
          state.voice = utterance.voice.name;
          state.calls++;
        },
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Open journey guide" }).click();
  const panel = page.getByRole("region", { name: "Chat with Lowkey" });
  await panel.getByRole("button", { name: "What is CORTEX?" }).click();
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { __testSpeech: { calls: number } }).__testSpeech
          .calls,
    ),
  ).toBe(0);
  await panel.getByRole("button", { name: "Read aloud" }).click();
  const said = await page.evaluate(
    () =>
      (
        window as unknown as {
          __testSpeech: { spoken: string; voice: string; calls: number };
        }
      ).__testSpeech,
  );
  expect(said.voice).toBe("Device voice");
  expect(said.spoken).toContain("academic workspace");
  expect(said.calls).toBe(1);
  await panel.getByRole("button", { name: "Stop reading answer" }).click();
});
