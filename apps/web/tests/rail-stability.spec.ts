import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("rail reveals labels without moving icons or obscuring the clicked destination", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // This regression exercises rail CSS and navigation, not the separately
  // tested 3D renderer. Avoid software-GPU contention on CI runners.
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement, id: string, ...args: unknown[]
    ) {
      if (["webgl", "webgl2", "experimental-webgl"].includes(id)) return null;
      return Reflect.apply(original, this, [id, ...args]);
    } as typeof original;
  });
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
        name: "Rail tester",
        university: "Synthetic",
        branch: "Computing",
        degree: "BEng",
        semester: 5,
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
  await page.goto("/workspace");
  const shell = page.locator(".shell");
  const rail = page.getByRole("navigation", { name: "Workspace navigation" });
  const main = page.locator("#study-main");
  const links = rail.locator("a .study-glyph");
  await expect(shell).toHaveAttribute("data-rail", "collapsed", { timeout: 20000 });
  const geometry = async () =>
    links.evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return { x: r.x, y: r.y };
      }),
    );
  const width = async () =>
    main.evaluate((n) => Math.round(n.getBoundingClientRect().width));
  const initial = await geometry(),
    full = await width();
  await rail.hover({ position: { x: 34, y: 106 } });
  await expect(shell).toHaveAttribute("data-rail", "expanded");
  await expect.poll(width).toBeLessThan(full - 130);
  await expect
    .poll(async () => Math.round((await rail.boundingBox())!.width))
    .toBe(228);
  const expanded = await geometry();
  expect(expanded.length).toBe(initial.length);
  for (let i = 0; i < initial.length; i++) {
    expect(Math.abs(initial[i].x - expanded[i].x)).toBeLessThanOrEqual(2);
    expect(Math.abs(initial[i].y - expanded[i].y)).toBeLessThanOrEqual(2);
  }
  await page.screenshot({
    path: "/tmp/cortex-stable-rail-expanded.png",
    animations: "disabled",
  });
  await page.mouse.move(900, 240);
  await expect(shell).toHaveAttribute("data-rail", "collapsed");
  await expect.poll(width).toBe(full);
  await page.screenshot({
    path: "/tmp/cortex-stable-rail-collapsed.png",
    animations: "disabled",
  });
  // Enter/leave rapidly, then click a known collapsed icon. The row must stay put.
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(34, 110);
    await page.mouse.move(400, 110);
  }
  await expect(shell).toHaveAttribute("data-rail", "collapsed");
  // Sidebar labels can be localized; use the verified route if title differs.
  const labLink = rail.locator('a[href="/lab"]');
  await expect(labLink).toBeVisible();
  await labLink.click({ position: { x: 23, y: 22 } });
  await expect(page).toHaveURL(/\/lab$/, { timeout: 15000 });
  await expect(page.locator("main h1")).toBeVisible({ timeout: 10000 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(1440);
});
