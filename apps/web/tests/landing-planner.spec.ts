import { expect, test } from "@playwright/test";

for (const width of [360, 1440]) {
  test("study planner chooses a usable path at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const scope = page.locator("#how");
    const goal = (name: string) => scope.getByRole("button", { name: new RegExp(name) });
    await expect(goal("Understand a concept")).toHaveAttribute("aria-pressed", "true");
    await expect(scope.getByRole("link", {name: "Try a search example"})).toHaveAttribute("href", "#lab");
    await goal("Practise for an exam").click();
    await expect(scope.getByRole("heading", {name: "Find the gaps before exam day."})).toBeVisible();
    await expect(scope.getByRole("link", {name: "Explore the exam demo"})).toHaveAttribute("href", "/demo/exam");
    await goal("Organise my study").click();
    await expect(scope.getByRole("heading", {name: "Keep a desk for your course."})).toBeVisible();
    await expect(scope.getByRole("link", {name: "Set up my workspace"})).toHaveAttribute("href", "/workspace");
    await goal("Understand a concept").click();
    await scope.getByRole("link", {name: "Try a search example"}).click();
    await expect(page).toHaveURL(/#lab$/);
    await page.getByRole("button", {name: "Next step"}).click();
    await expect(page.getByText("Step 2 / 5")).toBeVisible();
  });
}
