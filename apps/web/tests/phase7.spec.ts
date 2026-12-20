import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test.beforeEach(async ({ page }) => {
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
});
import type { Page } from "@playwright/test";

async function syntheticMic(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const ctx = new AudioContext();
        await ctx.resume();
        const destination = ctx.createMediaStreamDestination();
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        gain.gain.value = 0.02;
        oscillator.connect(gain).connect(destination);
        oscillator.start();
        Object.assign(window, {
          fixtureMic: destination.stream.getAudioTracks()[0],
        });
        return destination.stream;
      },
    });
  });
}

async function guest(page: Page) {
  const base = "http://127.0.0.1:8000/api/v1",
    headers = { "X-Cortex": "web" };
  expect(
    (
      await page.request.post(base + "/auth/register", {
        headers,
        data: { email: randomUUID() + "@example.test", password: randomUUID() },
      })
    ).status(),
  ).toBe(201);
  expect(
    (
      await page.request.post(base + "/onboarding", {
        headers,
        data: {
          name: "Guest",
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
        },
      })
    ).ok(),
  ).toBeTruthy();
}
for (const width of [360, 768, 1440])
  test("Private teaching room " + width, async ({ page, browser }) => {
    await page.setViewportSize({ width, height: 940 });
    const other = await browser.newContext();
    try {
      const partner = await other.newPage();
      if (width === 1440)
        await Promise.all([syntheticMic(page), syntheticMic(partner)]);
      await guest(partner);
      await page.goto("/rooms");
      await page
        .getByRole("textbox", { name: "Room title" })
        .fill("Synthetic search room");
      await page.getByRole("button", { name: "Create room" }).click();
      await page
        .getByRole("button", { name: "Create single-use invitation" })
        .click();
      const code = (await page.locator("code").textContent())!.trim();
      await partner.goto("/rooms");
      await partner
        .getByRole("textbox", { name: "Invitation code" })
        .fill(code);
      await partner.getByRole("button", { name: "Join private room" }).click();
      await expect(
        page.getByRole("button", { name: "Remove Guest" }),
      ).toBeVisible();
      await partner
        .getByLabel("Teaching note")
        .fill("Review how BFS expands the frontier");
      const started = Date.now();
      await partner.getByRole("button", { name: "Add note" }).click();
      await expect(
        page.getByText("Review how BFS expands the frontier", { exact: true }),
      ).toBeVisible();
      console.info(
        `Room note visible at ${width}px after ${Date.now() - started} ms`,
      );
      await page.getByText("Add a graph card", { exact: true }).click();
      await page.getByLabel("Graph definition").fill(
        JSON.stringify({
          nodes: [
            { id: "A", x: 30, y: 40 },
            { id: "B", x: 250, y: 100 },
          ],
          edges: [{ a: "A", b: "B" }],
          start: "A",
          goal: "B",
          directed: false,
        }),
      );
      await page
        .getByRole("button", { name: "Add graph", exact: true })
        .click();
      await partner
        .getByRole("button", { name: "Run BFS", exact: true })
        .click();
      await expect(partner.locator(".replay")).toBeVisible();
      await page
        .getByLabel("Room message")
        .fill("What enters the queue first?");
      await page.getByRole("button", { name: "Send message" }).click();
      await expect(
        partner.getByText(/What enters the queue first/),
      ).toBeVisible();
      if (width === 1440) {
        await page
          .getByRole("button", { name: "Edit note", exact: true })
          .first()
          .click();
        await page
          .getByLabel("Edit teaching note")
          .fill("Edited shared BFS note");
        await page.getByRole("button", { name: "Save note edit" }).click();
        await expect(
          partner.getByText("Edited shared BFS note", { exact: true }),
        ).toBeVisible();
        await page
          .getByRole("button", { name: "Move down", exact: true })
          .first()
          .click();
        await expect(
          partner
            .locator("article")
            .filter({ hasText: "Search example" })
            .getByRole("button", { name: "Move up", exact: true }),
        ).toBeDisabled();
        await page.getByLabel("Shared practice topic").selectOption("0201");
        await page
          .getByRole("button", { name: "Share practice question" })
          .click();
        await partner
          .getByRole("button", { name: "Start private answer" })
          .click();
        await partner.getByRole("radio").first().check();
        await partner
          .getByRole("button", { name: "Check private answer" })
          .click();
        await expect(
          partner.getByRole("heading", { name: /Private score/ }),
        ).toBeVisible();
        await expect(
          page.getByRole("heading", { name: /Private score/ }),
        ).toHaveCount(0);
        await page.getByRole("button", { name: "Review room recap" }).click();
        await page
          .getByRole("button", { name: "Confirm recap on board" })
          .click();
        await expect(
          partner.getByText(/^Room recap\s+\d+ teaching cards/),
        ).toBeVisible();
        const audioStarted = Date.now();
        await page
          .getByLabel("Call participant")
          .selectOption({ label: "Guest" });
        await page
          .getByRole("button", { name: "Start audio and enable microphone" })
          .click();
        await partner
          .getByRole("button", { name: "Accept audio and enable microphone" })
          .click();
        await expect(
          page.getByText("Audio connected · microphone on", { exact: true }),
        ).toBeVisible({ timeout: 15000 });
        await expect(
          partner.getByText("Audio connected · microphone on", { exact: true }),
        ).toBeVisible();
        await expect
          .poll(() =>
            partner
              .locator("audio")
              .evaluate((el) =>
                ((el as HTMLAudioElement).srcObject as MediaStream | null)
                  ?.getAudioTracks()
                  .some((t) => !t.muted),
              ),
          )
          .toBe(true);
        console.info(
          `Room audio connected and received a remote track after ${Date.now() - audioStarted} ms`,
        );
        await page.getByRole("button", { name: "End room audio" }).click();
        await expect(
          partner
            .getByText("Audio ended.", { exact: true })
            .or(
              partner.getByText(
                "Audio disconnected. You can continue in discussion.",
                { exact: true },
              ),
            ),
        ).toBeVisible();
        expect(
          await page.evaluate(
            () =>
              (window as unknown as { fixtureMic: MediaStreamTrack }).fixtureMic
                .readyState,
          ),
        ).toBe("ended");
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (process.env.PHASE7_SHOTS)
        await page.screenshot({
          path: "../../docs/screens/stage7/rooms-" + width + ".png",
          fullPage: true,
          mask: [page.locator("code")],
        });
      page.once("dialog", (d) => d.accept());
      await page.getByRole("button", { name: "Remove Guest" }).click();
      await expect(
        partner.getByText("Room access ended.", { exact: true }),
      ).toBeVisible();
    } finally {
      await other.close();
    }
  });
test("Local camera preview uses fixture stream and releases tracks", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getDisplayMedia", {
      value: undefined,
    });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 160;
        canvas.height = 100;
        const context = canvas.getContext("2d")!;
        context.fillStyle = "#1c6256";
        context.fillRect(0, 0, 160, 100);
        const stream = canvas.captureStream(5);
        Object.assign(window, { fixtureTrack: stream.getVideoTracks()[0] });
        return stream;
      },
    });
  });
  await page.goto("/live");
  await page.getByRole("button", { name: "Start camera" }).click();
  await expect(
    page.getByText("Camera preview active · local only"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Select current frame" }).click();
  await expect(
    page.getByRole("img", { name: "Selected visual frame" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Analyze selected frame" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Stop visual capture" }).click();
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { fixtureTrack: MediaStreamTrack }).fixtureTrack
          .readyState,
    ),
  ).toBe("ended");
  await page.getByRole("button", { name: "Choose screen" }).click();
  await expect(page.getByText(/capture is unavailable/i)).toBeVisible();
  if (process.env.PHASE7_SHOTS)
    await page.screenshot({
      path: "../../docs/screens/stage7/visual-1440.png",
      fullPage: true,
    });
});
