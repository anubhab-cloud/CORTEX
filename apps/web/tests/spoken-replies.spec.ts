import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
type Playback = { calls: { text: string; voice: string }[]; cancelled: number };
async function mockDeviceSpeech(page: Page) {
  await page.addInitScript(() => {
    const state = {
      calls: [] as { text: string; voice: string }[],
      cancelled: 0,
    };
    const voices = [
      { name: "Cloud", lang: "en-IN", localService: false },
      { name: "Device", lang: "en-IN", localService: true },
    ];
    Object.defineProperty(window, "__playback", { value: state });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      value: class {
        voice?: { name: string };
        lang = "";
        rate = 1;
        onend?: () => void;
        onerror?: () => void;
        constructor(public text: string) {}
      },
    });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => voices,
        addEventListener: () => {},
        removeEventListener: () => {},
        cancel: () => {
          state.cancelled++;
        },
        speak: (utterance: { text: string; voice: { name: string } }) => {
          state.calls.push({
            text: utterance.text,
            voice: utterance.voice.name,
          });
        },
      },
    });
  });
}
function playback(page: Page) {
  return page.evaluate(
    () => (window as unknown as { __playback: Playback }).__playback,
  );
}
test("Nova speaks only new scoped replies after opt-in, stops and forgets consent", async ({
  page,
}) => {
  await mockDeviceSpeech(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Open journey guide" }).click();
  const panel = page.getByRole("region", { name: "Chat with Lowkey" });
  async function ask(q: string) {
    await panel.getByLabel("Ask Lowkey").fill(q);
    await panel.getByRole("button", { name: "Send guide question" }).click();
  }
  await ask("What is CORTEX?");
  expect((await playback(page)).calls).toHaveLength(0);
  await panel.getByRole("button", { name: "Speak next replies" }).click();
  expect((await playback(page)).calls).toHaveLength(0);
  await ask("Tell me about private progress");
  await expect.poll(async () => (await playback(page)).calls.length).toBe(1);
  expect((await playback(page)).calls[0].voice).toBe("Device");
  expect(await panel.locator(".guide-reply").last().innerText()).toContain(
    (await playback(page)).calls[0].text,
  );
  await panel.getByRole("button", { name: "Stop spoken reply" }).click();
  expect((await playback(page)).cancelled).toBe(1);
  await panel.getByRole("button", { name: "Spoken replies on" }).click();
  await ask("Try a demo");
  expect((await playback(page)).calls).toHaveLength(1);
  await panel.getByRole("button", { name: "Speak next replies" }).click();
  await ask("What is CORTEX?");
  await panel.getByRole("button", { name: "Close journey guide" }).click();
  expect((await playback(page)).cancelled).toBe(2);
  await page.getByRole("button", { name: "Open journey guide" }).click();
  await expect(
    panel.getByRole("button", { name: "Speak next replies" }),
  ).toHaveAttribute("aria-pressed", "false");
  expect((await playback(page)).calls).toHaveLength(2);
});
test("full assistant speaks new completed turns, never previous chat history", async ({
  page,
}) => {
  const post = (path: string, data: unknown) =>
    page.request.post("http://127.0.0.1:8000/api/v1/" + path, {
      headers: { "X-Cortex": "web" },
      data,
    });
  expect(
    (
      await post("auth/register", {
        email: randomUUID() + "@example.test",
        password: randomUUID(),
      })
    ).status(),
  ).toBe(201);
  expect(
    (
      await post("onboarding", {
        name: "Taylor",
        university: "Synthetic",
        branch: "Computing",
        degree: "BEng",
        semester: 4,
        subjects: ["AI101"],
        locale: "en",
        language: "en",
        minutes: 30,
        goal: "Review search",
        style: "Concepts first",
        exams: [],
        show_activity: true,
      })
    ).ok(),
  ).toBeTruthy();
  await mockDeviceSpeech(page);
  await page.goto("/assistant");
  const send = async (q: string, count: number) => {
    await page.getByLabel("Draft question").fill(q);
    await page.getByLabel("Send question").click();
    await expect(page.locator(".response")).toHaveCount(count);
    await expect(page.getByLabel("Send question")).toBeVisible();
  };
  await send("Explain BFS", 1);
  expect((await playback(page)).calls).toHaveLength(0);
  await page.getByRole("button", { name: "Speak next replies" }).click();
  expect((await playback(page)).calls).toHaveLength(0);
  await send("Explain DFS", 2);
  await expect.poll(async () => (await playback(page)).calls.length).toBe(1);
  expect((await playback(page)).calls[0].voice).toBe("Device");
  expect((await playback(page)).calls[0].text.toLowerCase()).toMatch(
    /depth.first|dfs/,
  );
  await page.getByRole("button", { name: "Spoken replies on" }).click();
  expect((await playback(page)).cancelled).toBe(1);
  await send("Explain A*", 3);
  expect((await playback(page)).calls).toHaveLength(1);
  await page.getByLabel("New conversation").click();
  await expect(
    page.getByRole("button", { name: "Speak next replies" }),
  ).toHaveAttribute("aria-pressed", "false");
});
