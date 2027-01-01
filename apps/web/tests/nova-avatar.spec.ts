import { test, expect } from "@playwright/test";

test("Nova loads the original Loki asset and preserves the interactive guide", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/");
  const launcher = page.getByRole("button", { name: /Open journey guide/ });
  const model = launcher.locator(".nova-sculpture");
  await expect(model).toHaveAttribute("data-renderer", /webgl|model-poster/, {
    timeout: 45000,
  });
  await expect(model).toBeVisible();
  if ((await model.getAttribute("data-renderer")) === "webgl") {
    await expect(model.locator("canvas")).toBeVisible();
  }
  // Direct, same-origin glTF from the existing TerraSentinel project.
  const asset = await page.request.get("/loki-avatar.glb");
  expect(asset.ok()).toBeTruthy();
  expect((await asset.body()).subarray(0, 4).toString()).toBe("glTF");
  await launcher.click();
  const panel = page.getByRole("region", { name: "Chat with Lowkey" });
  // The animated character belongs to the launcher only. Opening chat must
  // never add a second model, picture, or decorative stage.
  await expect(panel).toBeVisible();
  await expect(panel.locator(".nova-sculpture, canvas, img")).toHaveCount(0);
  await expect(page.locator(".nova-sculpture")).toHaveCount(0);
  await panel.getByLabel("Ask Lowkey").fill("What is CORTEX?");
  await panel.getByRole("button", { name: "Send guide question" }).click();
  await expect(panel).toContainText("academic workspace");
  await panel.getByRole("button", { name: "Close journey guide" }).click();
  await expect(launcher.locator(".nova-sculpture")).toHaveAttribute(
    "data-renderer",
    /webgl|model-poster/,
    { timeout: 45000 },
  );
});

test("the exact Loki model poster preserves the guide without WebGL", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      id: string,
      ...args: unknown[]
    ) {
      if (id === "webgl" || id === "webgl2" || id === "experimental-webgl")
        return null;
      return Reflect.apply(get, this, [id, ...args]);
    } as typeof get;
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const launcher = page.getByRole("button", { name: /Open journey guide/ });
  await expect(launcher.locator(".nova-sculpture")).toHaveAttribute(
    "data-renderer",
    "model-poster",
  );
  expect((await page.request.get("/loki-avatar-poster.webp")).ok()).toBe(true);
  await launcher.click();
  const panel = page.getByRole("region", { name: "Chat with Lowkey" });
  await expect(panel.locator(".nova-sculpture, canvas, img")).toHaveCount(0);
  await panel.getByRole("button", { name: "What is CORTEX?" }).click();
  await expect(panel).toContainText("academic workspace");
});
