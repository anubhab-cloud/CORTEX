import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
for (const width of [1440, 360, 768])
  test("student journey " + width, async ({ page }) => {
    // This full sign-up, lesson, graph, search and sign-in journey includes
    // six screenshots; keep individual assertion deadlines unchanged.
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 900 });
    const email = randomUUID() + "@example.test",
      password = randomUUID();
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const shot = async (name: string) => {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.screenshot({
        path: "../../test-results/stage2/" + name + "-" + width + ".png",
        animations: "disabled",
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    };
    await page.goto("/");
    await page.getByText("Get Started").click();
    await expect(button("Create account")).toBeVisible();
    await shot("register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await button("Create account").click();
    await button("I saved my code").click();
    await page.getByLabel("Display name").fill("Mira");
    await page.getByLabel("Learning language").selectOption("bn");
    await button("Continue").click();
    await page.getByLabel("University").fill("Example Institute");
    await page.getByLabel("Degree").fill("BEng");
    await page.getByLabel("Branch").fill("Computer Science");
    await page.getByLabel("Semester").fill("5");
    await page.getByLabel("Discrete Mathematics").check();
    await shot("onboarding");
    await button("Continue").click();
    await page.getByLabel("Learning goal").fill("Understand agent design");
    await button("Continue").click();
    await button("Create workspace").click();
    await expect(page.getByText("Welcome, Mira")).toBeVisible();
    await page.getByText("Your study records", { exact: true }).click();
    const subject = page.getByRole("link", { name: /^Artificial Intelligence\b/ });
    await expect(subject).toHaveAttribute("href", "/learn?subject=AI101");
    await subject.click();
    await expect(
      page.getByRole("heading", { name: "Artificial Intelligence", exact: true }),
    ).toBeVisible();
    await shot("explorer");
    await page
      .locator("summary")
      .filter({ hasText: "Problem Solving" })
      .click();
    await page
      .getByRole("link", { name: "Breadth-first search (BFS)", exact: true })
      .click();
    await expect(button("Oldest entry")).toBeEnabled();
    await button("Oldest entry").click();
    await expect(page.getByText("Correct.", { exact: true })).toBeVisible();
    await page.getByLabel("Personal note").fill("Trace the queue by hand.");
    await button("Save note").click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await button("Bookmark").click();
    await expect(button("Remove bookmark")).toBeVisible();
    await button("Mark difficult").click();
    await expect(button("Finish revision")).toBeVisible();
    await button("Mark complete").click();
    await expect(button("Reopen topic")).toBeVisible();
    await shot("lesson");
    const nextTopic = page.getByRole("link", { name: "Next topic →" });
    await nextTopic.scrollIntoViewIfNeeded();
    // The floating avatar must not intercept the reader's primary action.
    await expect.poll(async () => {
      const [next, avatar] = await Promise.all([
        nextTopic.boundingBox(),
        page.locator(".journey-guide .guide-launch").boundingBox(),
      ]);
      if (!next || !avatar) return false;
      return next.x + next.width <= avatar.x ||
        avatar.x + avatar.width <= next.x ||
        next.y + next.height <= avatar.y ||
        avatar.y + avatar.height <= next.y;
    }).toBe(true);
    await nextTopic.click({ timeout: 10000 });
    await expect(
      page.getByRole("heading", { name: "Depth-first search (DFS)" }),
    ).toBeVisible();
    await page.getByText("← Previous").click();
    await expect(page.getByLabel("Personal note")).toHaveValue(
      "Trace the queue by hand.",
    );
    await page.getByText("View prerequisites →").click();
    await expect(page.getByText("Knowledge map")).toBeVisible();
    await shot("graph");
    await button("Zoom in").click();
    await expect(button("125%")).toBeVisible();
    await button("List view").click();
    await page
      .getByRole("button", { name: /Agent architecture · Not started/ })
      .click();
    await expect(
      page.getByRole("heading", { name: "Agent architecture" }),
    ).toBeVisible();
    await button("Search workspace").click();
    await page.getByLabel("Find a page").fill("FIFO");
    await expect(page.getByRole("link", { name: /FIFO queue/ })).toBeVisible();
    await page.getByLabel("Find a page").fill("no-match-zzq899");
    await expect(page.getByRole("link", { name: /FIFO queue/ })).toHaveCount(0);
    await expect(page.getByText("No matches. Try a topic, page, or keyword.")).toBeVisible();
    await page.getByLabel("Find a page").fill("FIFO");
    await page.getByRole("link", { name: /FIFO queue/ }).click();
    await expect(button("Reopen topic")).toBeVisible();
    await page.getByRole("button",{name:"Open account menu"}).click();
    await page.getByRole("link",{name:"Account settings",exact:true}).click();
    await button("Sign out").click();
    await page.getByText("Get Started").click();
    await button("Sign in").click();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await button("Take my seat").click();
    await expect(page.getByText("Welcome back, Mira")).toBeVisible();
    const completion = page.getByRole("progressbar", { name: "Course completion" });
    await expect(completion).toBeVisible();
    await expect(completion).toHaveAttribute("value", "1");
    await expect(completion).toHaveAttribute("max", "17");
    await expect(page.getByText(/^1 of 17 topics complete\./)).toBeVisible();
    await page.getByText("Your study records", { exact: true }).click();
    await expect(page.getByText(/BFS\) · Difficult/)).toBeVisible();
    await page.getByText("Your study records", { exact: true }).click();
    await shot("dashboard");
    await page.getByText("Resume lesson").click();
    await expect(page.getByLabel("Personal note")).toHaveValue(
      "Trace the queue by hand.",
    );
    await expect(button("Remove bookmark")).toBeVisible();
    await button("Finish revision").click();
    await expect(button("Add to revision")).toBeVisible();
  });

test("recover with saved code and edit the profile", async ({ page }) => {
  const email = randomUUID() + "@example.test";
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/workspace");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(randomUUID());
  await click("Create account");
  const code = await page.locator("code").innerText();
  await click("I saved my code");
  await click("Sign out");
  await page.getByText("Get Started").click();
  await click("Reset password");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Recovery code").fill(code);
  await page.getByLabel("New password").fill(randomUUID());
  await click("Reset password");
  await click("I saved my code");
  await page.getByLabel("Display name").fill("Alex");
  await click("Continue");
  for (const field of ["University", "Degree", "Branch"])
    await page.getByLabel(field).fill("Demo");
  await click("Continue");
  await page.getByLabel("Learning goal").fill("Practice");
  await click("Continue");
  await click("Create workspace");
  await page.getByRole("button",{name:"Open account menu"}).click();
    await page.getByRole("link",{name:"Account settings",exact:true}).click();
  await click("Edit preferences");
  await page.getByLabel("Display name").fill("River");
  await click("Continue");
  await click("Continue");
  await click("Continue");
  await click("Save changes");
  await expect(page.getByText("Welcome, River")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Welcome, River")).toBeVisible();
});
