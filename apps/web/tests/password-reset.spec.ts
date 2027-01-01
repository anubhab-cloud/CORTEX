import { expect, test } from "@playwright/test";

test("email link reset stays generic and never transmits a token until confirmed", async ({
  page,
}) => {
  let requested = false;
  let confirmed = false;
  await page.route("**/api/v1/auth/reset/request", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      email: "fixture@example.test",
    });
    requested = true;
    await route.fulfill({ status: 202, json: { status: "accepted" } });
  });
  await page.route("**/api/v1/auth/reset/confirm", async (route) => {
    confirmed = true;
    expect(route.request().postDataJSON()).toEqual({
      token: "a".repeat(43),
      password: "synthetic-password-123",
    });
    await route.fulfill({
      json: { status: "reset", recovery_code: "new-synthetic-recovery-code" },
    });
  });
  await page.goto("/reset-password");
  await page.getByLabel("Email").fill("fixture@example.test");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText(
    "If this account is eligible",
  );
  expect(requested).toBeTruthy();
  await page.goto("/reset-password#token=" + "a".repeat(43));
  await expect(page).toHaveURL(/\/reset-password$/);
  expect(confirmed).toBeFalsy();
  await page
    .getByLabel("New password", { exact: true })
    .fill("synthetic-password-123");
  await page.getByLabel("Confirm password").fill("wrong-password-12345");
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.locator(".account-box").getByRole("alert")).toContainText(
    "do not match",
  );
  expect(confirmed).toBeFalsy();
  await page.getByLabel("Confirm password").fill("synthetic-password-123");
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(
    page.getByRole("heading", { name: "Save your new recovery code" }),
  ).toBeVisible();
  await expect(page.locator("code")).toHaveText("new-synthetic-recovery-code");
  expect(confirmed).toBeTruthy();
});
