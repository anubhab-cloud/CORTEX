import { test, expect } from "@playwright/test";

test("settings exposes test checkout only to admins and verifies status after return", async ({
  page,
}) => {
  let admin = false,
    ready = false,
    prepared = false;
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.slice(7);
    let data: unknown = {};
    if (path === "/auth/me")
      data = {
        id: "fixture-admin",
        email: "fixture@example.invalid",
        role: admin ? "admin" : "student",
      };
    if (path === "/profile")
      data = {
        name: "Demo student",
        locale: "en",
        language: "en",
        university: "Example",
        degree: "CSE",
        branch: "CSE",
        semester: 3,
        subjects: ["AI"],
        minutes: 30,
        goal: "Learn",
        style: "Examples",
        exams: [],
      };
    if (path === "/dashboard")
      data = {
        progress: [],
        summary: { completed: 0, total: 2 },
        bookmarks: [],
      };
    if (path === "/catalog")
      data = {
        subjects: [],
        resources: [],
        modules: [],
        graph: { nodes: [], edges: [] },
      };
    if (path === "/payments/test/options")
      data = { enabled: ready, amount_paise: ready ? 1234 : null };
    if (path === "/payments/test/checkout") {
      expect(route.request().headers()["x-account"]).toEqual("fixture-admin");
      if (route.request().postDataJSON().action === "create") {
        prepared = true;
        data = { status: "created", checkout_url: "https://rzp.io/i/fixture" };
      } else
        data = {
          status: prepared ? "paid" : "not_created",
          checkout_url: null,
        };
    }
    await route.fulfill({ json: data });
  });
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "Demo student" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Payment sandbox" }),
  ).toHaveCount(0);
  admin = true;
  await page.reload();
  await expect(
    page.getByText(/Not configured\. Student features/),
  ).toBeVisible();
  ready = true;
  await page.reload();
  await page.getByRole("button", { name: "Refresh status" }).click();
  await expect(
    page.getByText("No test checkout prepared today."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Prepare test checkout" }).click();
  await expect(
    page.getByRole("link", { name: /Open Razorpay test checkout/ }),
  ).toHaveAttribute("href", "https://rzp.io/i/fixture");
  await page.getByRole("button", { name: "Refresh status" }).click();
  await expect(
    page.getByText("Test payment confirmed by Razorpay."),
  ).toBeVisible();
});
