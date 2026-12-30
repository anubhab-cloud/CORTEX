import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

for (const width of [360, 1440]) {
  test(`visual study starter is editable at ${width}`, async ({ page }) => {
    await page.setViewportSize({width,height:900});
    const post = (path: string, data: unknown) => page.request.post(
      "http://127.0.0.1:8000/api/v1/" + path,
      {headers: {"X-Cortex":"web"}, data},
    );
    expect((await post("auth/register", {email:randomUUID()+"@example.test", password:randomUUID()})).status()).toBe(201);
    expect((await post("onboarding", {
      name:"Visual Tester", university:"Synthetic", branch:"Computing", degree:"BEng", semester:5,
      subjects:["AI101"], locale:"en", language:"en", minutes:30, goal:"Review search",
      style:"Concepts first", exams:[], show_activity:true,
    })).ok()).toBeTruthy();
    await page.goto("/assistant");
    if (width < 1050) await page.getByText("Visual prompts and study tools",{exact:false}).click();
    await page.getByRole("button",{name:/Trace a search/}).click();
    const draft = page.getByRole("textbox",{name:"Draft question"});
    await expect(draft).toHaveValue("Trace BFS step by step in the lab");
    await expect(draft).toBeFocused();
    await expect(page.getByRole("button",{name:"Send question"})).toBeEnabled();
    await draft.fill("Compare BFS and DFS");
    await expect(draft).toHaveValue("Compare BFS and DFS");
    await page.getByRole("button",{name:/Trace a search/}).click();
    await page.getByRole("button",{name:"Send question"}).click();
    await expect(page.getByText("Open in laboratory", {exact:false})).toBeVisible({timeout:15000});
    const replay = page.locator(".replay");
    await expect(replay).toBeVisible();
    await expect(replay.getByLabel("Execution timeline")).toBeVisible();
    await replay.getByRole("button",{name:"End",exact:true}).click();
    await expect(replay).toContainText("BFS");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({path:`../../test-results/assistant-guide-${width}.png`,fullPage:true,animations:"disabled"});
  });
}
