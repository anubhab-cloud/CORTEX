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
for (const width of [1440, 768, 360])
  test("Assistant " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 950 });
    const shot = async (name: string) => {
      await page.evaluate(() =>
        document.fonts.ready.then(() => window.scrollTo(0, 0)),
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.screenshot({
        path:
          (process.env.CORTEX_EVIDENCE === "1"
            ? "../../docs/screens/stage3/"
            : "../../test-results/stage3/") +
          name +
          "-" +
          width +
          ".png",
        animations: "disabled",
        fullPage: true,
      });
    };
    const send = async (q: string) => {
      await page.getByLabel("Draft question").fill(q);
      await page.getByLabel("Send question").click();
    };
    const queue = async () =>
      (
        await (
          await page.request.get("http://127.0.0.1:8000/api/v1/context/0201")
        ).json()
      ).revision;
    await page.goto("/assistant");
    await send("Explain BFS");
    await expect(
      page.locator(".source").first().getByRole("link"),
    ).toHaveAttribute("href", "/learn?topic=0201");
    await page.getByText(/Execution events/).click();
    await expect(page.getByText(/Verified course references/)).toBeVisible();
    await shot("assistant");
    await send("Add BFS to revision");
    const confirm = page.getByRole("button", { name: "Confirm", exact: true });
    await expect(confirm).toBeVisible();
    expect(await queue()).toEqual([]);
    await confirm.click();
    await expect(page.getByText("Action confirmed")).toBeVisible();
    expect(await queue()).toEqual(["0201"]);
    await page.reload();
    await page.getByText("Conversation history").click();
    await page.locator(".thread").filter({ hasText: "Explain BFS" }).click();
    await expect(page.getByText("Action confirmed")).toBeVisible();
    await page.getByText("Conversation history").click();
    page.once("dialog", (d) => d.accept());
    await page.getByText("Delete conversation").click();
    await expect(page.getByText("What are you learning?")).toBeVisible();
    await page.goto("/learn?topic=0201");
    await page
      .locator("nav:visible")
      .getByRole("button", { name: "Assistant" })
      .click();
    await send("Show prerequisites for this topic");
    await expect(page.locator(".response")).toContainText(/prerequisites/i);
    if (width === 1440) await shot("dock");
    if (width === 1440) {
      await send("Save note: FIFO practice");
      await confirm.click();
      await expect(page.getByText("Action confirmed")).toBeVisible();

      await expect(
        page.getByLabel("Personal note", { exact: true }),
      ).toHaveValue("FIFO practice");
      await page.getByText("Full screen").click();
      await page.getByLabel("New conversation").click();
      await send("Explain DFS");
      await expect(
        page.locator(".source").first().getByRole("link"),
      ).toHaveAttribute("href", "/learn?topic=0202");
      await send("Explain this more simply");
      await expect(
        page
          .locator(".response")
          .nth(1)
          .locator(".source")
          .first()
          .getByRole("link"),
      ).toHaveAttribute("href", "/learn?topic=0202");
    }
    await page.goto("/evaluation");
    await expect(page.getByRole("heading", { name: /60 of 60/ })).toBeVisible();
    await shot("evaluation");
  });
test("Stream outage preserves draft", async ({ page }) => {
  await page.goto("/assistant");
  await page.route("**/chat/stream", (route) => route.abort());
  await page.getByLabel("Draft question").fill("Explain DFS");
  await page.getByLabel("Send question").click();
  await expect(page.locator(".conversation").getByRole("alert")).toBeVisible();
  await expect(page.getByLabel("Draft question")).toHaveValue("Explain DFS");
});

test("A lost stream response recovers saved messages without reposting", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/assistant");
  let posts = 0;
  await page.route("**/chat/stream", async (route) => {
    posts++;
    // The real API completes the turn, but the client receives no response.
    await route.fetch();
    await route.abort();
  });
  await page.getByLabel("Draft question").fill("Explain DFS");
  await page.getByLabel("Send question").click();
  await expect(page.locator(".response")).toHaveCount(1);
  await expect(page.locator(".question")).toHaveCount(1);
  await expect(page.locator(".response")).toContainText("completed");
  await expect(page.getByLabel("Draft question")).toHaveValue("");
  expect(posts).toBe(1);
  await expect(page.locator(".conversation").getByRole("alert")).toHaveCount(0);
});
