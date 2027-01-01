import { expect, test } from "@playwright/test";
for (const width of [390, 1440]) {
  test(
    "profile menu, browser-only photo and actual settings controls at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({
        colorScheme: width === 390 ? "dark" : "light",
        reducedMotion: "reduce",
      });
      let profile = {
        name: "Taylor Student",
        university: "JSS",
        degree: "BEng",
        branch: "CSE",
        semester: 5,
        minutes: 30,
        style: "Examples first",
        goal: "Review search",
        locale: "en",
        language: "en",
        subjects: ["AI101"],
        show_activity: true,
        exams: [] as string[],
      };
      let saved: typeof profile | undefined;
      const writes: string[] = [];
      await page.route("**/api/v1/**", async (route) => {
        const path = new URL(route.request().url()).pathname.replace(
          /^.*\/api\/v1\//,
          "",
        );
        const method = route.request().method();
        if (method !== "GET" && method !== "OPTIONS") writes.push(path);
        let json: unknown = {};
        if (path === "auth/me")
          json = {
            id: "profile-fixture-student",
            role: "student",
            email: "taylor@example.test",
            email_verified: false,
          };
        else if (path === "profile" && method === "PUT") {
          saved = route.request().postDataJSON();
          profile = saved!;
          json = profile;
        } else if (path === "profile") json = profile;
        else if (path === "catalog")
          json = {
            courses: [],
            modules: [],
            subjects: [{ id: "AI101", title: "Artificial Intelligence" }],
            resources: [],
            graph: { nodes: [], edges: [] },
          };
        else if (path === "dashboard")
          json = {
            progress: [],
            summary: { completed: 0, total: 0, percentage: 0 },
            last_topic: null,
            notes: [],
            bookmarks: [],
            activity: [],
          };
        else if (path === "auth/options") json = { email_reset: false };
        else if (
          path === "rooms" ||
          path === "conversations" ||
          path === "cram/subjects"
        )
          json = [];
        else if (path === "ai/status") json = { state: "disabled" };
        await route.fulfill({ json });
      });
      await page.goto("/workspace");
      const avatar = page.getByRole("button", { name: "Open account menu" });
      await avatar.click();
      const panel = page.getByRole("region", { name: "Account menu" });
      await expect(panel).toContainText("Taylor Student");
      await expect(
        panel.getByRole("link", { name: "Change profile photo" }),
      ).toHaveAttribute("href", "/settings#profile-photo");
      await page.screenshot({
        path: test.info().outputPath("account-menu.png"),
        animations: "disabled",
      });
      await page.keyboard.press("Escape");
      await expect(panel).toHaveCount(0);
      await expect(avatar).toBeFocused();
      await avatar.click();
      await panel.getByRole("link", { name: "Account settings" }).click();
      await expect(
        page.getByRole("heading", { name: "This seat’s yours." }),
      ).toBeVisible();
      await expect(page.locator(".settings-desk")).toHaveCSS("background-color", "rgb(37, 54, 47)");
      await expect(page.locator(".settings-desk")).toHaveCSS("background-image", "none");
      await expect(
        page.getByText("CORTEX / Personal workspace", { exact: true }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Delete account (unavailable)" }),
      ).toBeDisabled();
      await expect(
        page.getByText("Account deletion is not available here.", { exact: true }),
      ).toHaveCount(0);

      await expect(panel).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Save changes", exact: true }),
      ).toBeDisabled();
      await expect(
        page.getByText("Optional profile photo · saved on this browser only."),
      ).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.screenshot({
        path: test.info().outputPath("settings.png"),
        fullPage: true,
        animations: "disabled",
      });
      const png = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAABgAAAAgCAIAAACHPC9vAAAAJ0lEQVR4nGOU9jFioAZgooopowaNGjRq0KhBowaNGjRq0KhBA24QAKBRANnpZqg7AAAAAElFTkSuQmCC",
        "base64",
      );
      await page.getByLabel("Profile photo file").setInputFiles({
        name: "profile.png",
        mimeType: "image/png",
        buffer: png,
      });
      await expect(page.getByText("Photo saved on this device.")).toBeVisible();
      await expect(avatar.locator(".profile-avatar-image")).toHaveAttribute(
        "style",
        /data:image\//,
      );
      expect(writes).toEqual([]);
      await page.reload();
      await expect(avatar.locator(".profile-avatar-image")).toHaveAttribute(
        "style",
        /data:image\//,
      );
      await page.getByRole("button", { name: "Remove", exact: true }).click();
      await expect(
        page.getByText("Photo removed from this device."),
      ).toBeVisible();
      await expect(avatar.locator(".profile-avatar-image")).not.toHaveAttribute(
        "style",
        /data:image\//,
      );
      await page.getByLabel("Call me").fill("Mira Student");
      await page.getByLabel("Minutes per day").fill("45");
      await page.getByRole("button", { name: "Examples first: On" }).click();
      await page
        .getByRole("button", { name: "Activity timeline: Shown" })
        .click();
      await page.getByLabel("App language").selectOption("hi");
      await page.getByRole("button", { name: "Snow effect: Off" }).click();
      await expect(
        page.getByRole("button", { name: "Snow background" }),
      ).toHaveAttribute("aria-pressed", "true");
      await page.getByText("Change password", { exact: true }).click();
      await expect(
        page.getByText(/select Reset password on the sign-in screen/),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Save changes", exact: true })
        .click();
      await expect.poll(() => saved?.name).toBe("Mira Student");
      expect(saved).toMatchObject({
        minutes: 45,
        style: "Concepts first",
        show_activity: false,
        locale: "hi",
        subjects: ["AI101"],
        goal: "Review search",
      });
      expect(writes).toEqual(["profile"]);
    },
  );
}
