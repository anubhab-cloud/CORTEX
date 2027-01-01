import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("unconfigured provider has an honest disabled sign-in, existing registration stays available", async ({
  page,
}) => {
  await page.goto("/workspace");
  await expect(
    page.getByText("Google sign-in is not configured on this deployment."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Create account", exact: true }),
  ).toBeEnabled();
});

test("Google sign-in starts only after explicit click", async ({ page }) => {
  let started = false;
  await page.route("**/api/v1/auth/options", (route) =>
    route.fulfill({ json: { google: true, email_verification: true } }),
  );
  await page.route("**/api/v1/auth/google/start", async (route) => {
    started = true;
    expect(route.request().method()).toBe("POST");
    await route.fulfill({
      json: {
        url: "https://accounts.google.com/o/oauth2/v2/auth?state=fixture",
      },
    });
  });
  await page.route("https://accounts.google.com/**", (route) =>
    route.fulfill({
      body: "Synthetic Google authorization page",
      contentType: "text/plain",
    }),
  );
  await page.goto("/workspace");
  const button = page.getByRole("button", { name: "Continue with Google" });
  await expect(button).toBeEnabled();
  expect(started).toBeFalsy();
  await button.click();
  await expect(page).toHaveURL(/accounts\.google\.com/);
  expect(started).toBeTruthy();
});

test("unverified account cannot see private workspace, shows resend and confirmation state", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 850 });
  let required = true;
  const account = {
    id: "00000000-0000-0000-0000-000000000001",
    email: "fixture@example.test",
    role: "student",
  };
  await page.route("**/api/v1/auth/options", (route) =>
    route.fulfill({ json: { google: true, email_verification: true } }),
  );
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      json: {
        ...account,
        email_verified: !required,
        email_verification_required: required,
      },
    }),
  );
  await page.route("**/api/v1/auth/email/resend", (route) =>
    route.fulfill({ json: { status: "sent" } }),
  );
  await page.route("**/api/v1/auth/email/verify", async (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ token: "a".repeat(43) });
    required = false;
    await route.fulfill({
      json: {
        ...account,
        email_verified: true,
        email_verification_required: false,
      },
    });
  });
  await page.route("**/api/v1/profile", (route) =>
    route.fulfill({
      status: 503,
      json: { message: "Synthetic fixture complete" },
    }),
  );
  for (const path of [
    "/assistant",
    "/settings",
    "/rooms",
    "/learn",
    "/knowledge",
    "/exam",
    "/live",
    "/evaluation",
    "/lab",
    "/lab/search",
    "/workspace",
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "Check your inbox." }),
    ).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Resend email" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Verification link sent",
  );
  const scan = await new AxeBuilder({ page })
    .include(".account-box")
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(scan.violations).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await page
    .getByLabel("Verification link or code")
    .fill("https://example.test/verify-email#token=" + "a".repeat(43));
  await page.getByRole("button", { name: "Verify email" }).click();
  await expect(page.getByText("Synthetic fixture complete")).toBeVisible();
});

test("mail-link page requires explicit confirmation and keeps its token out of the URL", async ({
  page,
}) => {
  let confirmed = false;
  await page.route("**/api/v1/auth/email/verify", async (route) => {
    confirmed = true;
    expect(route.request().postDataJSON()).toEqual({ token: "b".repeat(43) });
    await route.fulfill({ status: 401, json: { message: "Request failed" } });
  });
  await page.goto("/verify-email#token=" + "b".repeat(43));
  await expect(
    page.getByRole("button", { name: "Confirm email" }),
  ).toBeEnabled();
  await expect(page).toHaveURL(/\/verify-email$/);
  expect(confirmed).toBeFalsy();
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.locator(".account-box").getByRole("alert")).toContainText(
    "Sign in to the account",
  );
  expect(confirmed).toBeTruthy();
});

test("failed provider lookup offers retry without misrepresenting verification policy", async ({
  page,
}) => {
  let available = false;
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({ status: 401, json: { message: "Request failed" } }),
  );
  await page.route("**/api/v1/auth/options", (route) =>
    available
      ? route.fulfill({ json: { google: true, email_verification: true } })
      : route.fulfill({
          status: 503,
          json: { message: "Temporarily unavailable" },
        }),
  );
  await page.goto("/workspace");
  await expect(page.getByText("Could not check Google sign-in.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeDisabled();
  await expect(
    page.getByText("Protected academic preview.", { exact: false }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Create account", exact: true }),
  ).toBeEnabled();
  available = true;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeEnabled();
  await expect(
    page.getByText("We require email ownership verification", { exact: false }),
  ).toBeVisible();
});
