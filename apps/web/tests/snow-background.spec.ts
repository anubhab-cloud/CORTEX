import { expect, test } from "@playwright/test";

for (const width of [360, 1280]) {
  test(
    "snow background is opt-in, private and independent of color mode at " +
      width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      await page.emulateMedia({
        colorScheme: "light",
        reducedMotion: "no-preference",
      });
      let signedIn = true;
      // Synthetic student fixture; the test checks appearance only, never a real account.
      await page.route("**/api/v1/**", async (route) => {
        const path = new URL(route.request().url()).pathname.replace(
          /^.*\/api\/v1\//,
          "",
        );
        if (path === "auth/me" && !signedIn) {
          await route.fulfill({ status: 401, json: {} });
          return;
        }
        let json: unknown = {};
        if (path === "auth/me") json = { id: "snow-test-account" };
        else if (path === "profile")
          json = {
            name: "Taylor",
            language: "en",
            locale: "en",
            subjects: ["AI101"],
          };
        else if (path === "catalog") json = { graph: { nodes: [], edges: [] } };
        else if (path === "dashboard") json = { last_topic: null };
        else if (
          path === "rooms" ||
          path === "cram/subjects" ||
          path === "conversations"
        )
          json = [];
        else if (path === "ai/status") json = { state: "disabled" };
        await route.fulfill({ json });
      });
      await page.goto("/rooms");
      const root = page.locator("html");
      const toggle = page.getByRole("button", { name: "Snow background" });
      const style = () =>
        page.locator(".shell").evaluate((el) => {
          const layer = getComputedStyle(el, "::after");
          return {
            content: layer.content,
            animation: layer.animationName,
            pointerEvents: layer.pointerEvents,
            zIndex: layer.zIndex,
            blendMode: layer.mixBlendMode,
            backgroundImage: layer.backgroundImage,
          };
        });
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      expect((await style()).content).toBe("none");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      await expect(root).toHaveAttribute("data-snow", "on");
      const light = await style();
      expect(light.animation).toBe("snow-background-fall");
      expect(light.pointerEvents).toBe("none");
      expect(Number(light.zIndex)).toBeGreaterThan(0);
      expect(light.blendMode).toBe("screen");
      expect(light.backgroundImage.match(/radial-gradient/g)?.length).toBeGreaterThanOrEqual(11);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.getByRole("button", { name: "Switch to dark mode" }).click();
      await expect(root).toHaveAttribute("data-theme", "dark");
      expect((await style()).backgroundImage).not.toBe(light.backgroundImage);
      // Capture the live animated state on the private app; no guest snow.
      await page.screenshot({
        path: test.info().outputPath("private-snow.png"),
      });
      await page.reload();
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      await page.emulateMedia({ reducedMotion: "reduce" });
      expect((await style()).animation).toBe("none");
      // Verify painted pixels, not just CSS properties: room canvas is opaque,
      // so an earlier negative-z-index implementation left the snow invisible
      // even though its computed animation was active. Change only the snow
      // layer visibility while holding the actual rendered route still.
      const board = page.locator("#study-main");
      await expect(board).toBeVisible();
      const box = (await board.boundingBox())!;
      const clip = {
        x: Math.ceil(box.x),
        y: Math.ceil(box.y),
        width: Math.floor(box.width),
        height: Math.min(500, Math.floor(box.height), 850 - Math.ceil(box.y)),
      };
      const frozen = await page.addStyleTag({
        content: ".journey-guide { visibility: hidden !important; }",
      });
      const withoutSnow = await page.addStyleTag({
        content: ".shell::before,.shell::after { visibility: hidden !important; }",
      });
      const noFlakes = await page.screenshot({ clip });
      await withoutSnow.evaluate((el) => el.parentNode?.removeChild(el));
      const withFlakes = await page.screenshot({ clip });
      expect(withFlakes.equals(noFlakes)).toBe(false);
      await frozen.evaluate((el) => el.parentNode?.removeChild(el));
      await page
        .getByRole("textbox", { name: "Room title" })
        .fill("Snow does not block controls");
      await page.goto("/assistant");
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".assistant-page")).toBeVisible();
      const assistantLayer = await page
        .locator(".assistant-page")
        .evaluate((el) => getComputedStyle(el, "::after").content);
      expect(assistantLayer).toBe('""');
      await toggle.press("Enter");
      await expect(root).toHaveAttribute("data-snow", "off");
      await toggle.press("Enter");
      await page.goto("/");
      await expect(toggle).toHaveCount(0);
      expect(
        await page
          .locator(".landing")
          .evaluate((el) => getComputedStyle(el, "::after").content),
      ).toBe("none");
      // An already-saved preference must not activate on the sign-in gate.
      signedIn = false;
      await page.goto("/rooms");
      await expect(toggle).toHaveCount(0);
      await expect(page.locator(".entry")).toBeVisible();
      expect(
        await page
          .locator(".entry")
          .evaluate((el) => getComputedStyle(el, "::after").content),
      ).toBe("none");
    },
  );
}
