import {
  expect,
  test,
  request,
  type APIRequestContext,
} from "@playwright/test";
import { randomUUID } from "node:crypto";

async function enter(client: APIRequestContext, name: string) {
  const post = (path: string, data: unknown) =>
    client.post("http://127.0.0.1:8000/api/v1/" + path, {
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
        name,
        university: "Synthetic",
        branch: "Computing",
        degree: "BEng",
        semester: 4,
        subjects: ["AI101"],
        locale: "en",
        language: "en",
        minutes: 30,
        goal: "Review algorithms",
        style: "Concepts first",
        exams: [],
        show_activity: true,
      })
    ).ok(),
  ).toBeTruthy();
}
for (const width of [390, 1440]) {
  test("creative lobby and live chalkboard at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 980 });
    await page.emulateMedia({
      colorScheme: width === 390 ? "dark" : "light",
      reducedMotion: "reduce",
    });
    await enter(page.request, "Taylor");
    const guestContext = await request.newContext({
      baseURL: "http://127.0.0.1:8000/api/v1/",
      extraHTTPHeaders: { "X-Cortex": "web" },
    });
    try {
      await enter(guestContext, "Jamie");
      await page.goto("/rooms");
      await expect(
        page.getByRole("heading", { name: "Pull up a chair." }),
      ).toBeVisible();
      await page.getByLabel("Room title").fill("DBMS revision");
      await page.locator(".rooms-studio").screenshot({
        path: test.info().outputPath("lobby.png"),
        animations: "disabled",
      });
      await page
        .getByRole("button", { name: "Create room", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "DBMS revision", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Pull up a chair." }),
      ).toHaveCount(0);
      // Exercise a real acknowledgement race: the host starts typing the
      // next card while the first successful write is still in flight.
      const first = "Normalisation\nOur root topic";
      const second = "2NF\nNo partial dependency on a key.";
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let submitted = () => {};
      const received = new Promise<void>((resolve) => {
        submitted = resolve;
      });
      await page.route(
        "**/api/v1/rooms/*/board",
        async (route) => {
          if (route.request().method() !== "POST") return route.continue();
          submitted();
          await gate;
          await route.continue();
        },
        { times: 1 },
      );
      const noteBox = page.getByLabel("Teaching note");
      const addNote = page.getByRole("button", { name: "Add note" });
      try {
        await noteBox.fill(first);
        await addNote.click();
        await received;
        await noteBox.fill(second);
      } finally {
        release();
      }
      await expect(page.getByText(first, { exact: true })).toBeVisible();
      await expect(noteBox).toHaveValue(second);
      await addNote.click();
      await expect(page.getByText(second, { exact: true })).toBeVisible();
      const third = "3NF\nNo transitive dependency.";
      await noteBox.fill(third);
      await addNote.click();
      await expect(page.getByText(third, { exact: true })).toBeVisible();
      await page
        .getByRole("button", { name: "Create single-use invitation" })
        .click();
      const ticket = (await page
        .locator(".rooms-invite code")
        .textContent())!.trim();
      const joined = await guestContext.post("rooms/join", {
        data: { code: ticket, alias: "Jamie" },
      });
      expect(joined.ok()).toBeTruthy();
      const { id } = await joined.json();
      expect(
        JSON.stringify(await (await guestContext.get("rooms/" + id)).json()),
      ).toContain("Our root topic");
      expect(
        (
          await guestContext.post("rooms/" + id + "/messages", {
            data: { body: "Is this in 2NF?" },
          })
        ).status(),
      ).toBe(201);
      await expect(
        page.getByText("Is this in 2NF?", { exact: true }),
      ).toBeVisible();
      await page.getByLabel("Room message").fill("Yes, now check 3NF.");
      await page.getByRole("button", { name: "Send message" }).click();
      await expect
        .poll(async () =>
          JSON.stringify(await (await guestContext.get("rooms/" + id)).json()),
        )
        .toContain("Yes, now check 3NF.");
      await expect(page.locator(".room-sticky-card")).toHaveCount(3);
      await page.getByText("Add a graph card", { exact: true }).click();
      const addGraph = page.getByRole("button", {
        name: "Add graph",
        exact: true,
      });
      await page.getByLabel("Import AI Lab JSON (optional)").check();
      await page.getByLabel("Graph definition").fill("{ invalid");
      await addGraph.click();
      await expect(page.getByText(/This is not valid JSON/)).toBeVisible();
      await expect(page.locator(".room-sticky-card")).toHaveCount(3);
      await page.getByLabel("Import AI Lab JSON (optional)").uncheck();
      await page.getByLabel("Connections and costs").fill("A X 2");
      await addGraph.click();
      await expect(
        page.getByText(/Every edge must connect two existing nodes/),
      ).toBeVisible();
      await page.getByLabel("Connections and costs").fill("A B 1\nB D 2");
      await addGraph.click();
      await expect(
        page.getByRole("img", { name: "Graph from A to D" }),
      ).toBeVisible();
      await expect(page.locator(".room-sticky-card")).toHaveCount(4);
      await expect
        .poll(async () => {
          const view = await (await guestContext.get("rooms/" + id)).json();
          const card = view.board.elements.find(
            (item: { card: { type: string } }) => item.card.type === "graph",
          )?.card;
          return card?.graph.edges;
        })
        .toEqual([
          { a: "A", b: "B", w: 1 },
          { a: "B", b: "D", w: 2 },
        ]);
      await page.getByRole("button", { name: "Run BFS", exact: true }).click();
      await expect(page.locator(".replay")).toBeVisible();

      await expect(page.locator(".rooms-talk")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.locator(".rooms-studio").screenshot({
        path: test.info().outputPath("room.png"),
        animations: "disabled",
        mask: [page.locator(".rooms-invite code")],
      });
      await page.getByRole("button", { name: "All tables" }).click();
      await expect(
        page.getByRole("heading", { name: "Tables you left open" }),
      ).toBeVisible();
      await page.getByRole("button", { name: /DBMS revision.*Rejoin/ }).click();
      await expect(
        page.getByText("Yes, now check 3NF.", { exact: true }),
      ).toBeVisible();
    } finally {
      await guestContext.dispose();
    }
  });
}
