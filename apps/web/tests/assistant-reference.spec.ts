import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";

const api = process.env.CORTEX_TEST_API_URL ?? "http://127.0.0.1:8000/api/v1";
for (const width of [390, 1440]) {
  test(`assistant study-board and signed-in Lowkey at ${width}`, async ({page}, info) => {
    const post = (path:string,data:unknown) => page.request.post(api+path,{headers:{"X-Cortex":"web"},data});
    expect((await post("/auth/register",{email:randomUUID()+"@example.test",password:randomUUID()})).status()).toBe(201);
    expect((await post("/onboarding",{name:"Taylor",university:"Synthetic",degree:"BEng",branch:"Computing",semester:5,subjects:["AI101"],locale:"en",language:"en",minutes:30,goal:"Review BFS",style:"Concepts first",exams:[],show_activity:true})).ok()).toBeTruthy();
    await page.setViewportSize({width,height:950});
    await page.emulateMedia({colorScheme:width===390?"dark":"light",reducedMotion:"reduce"});
    await page.goto("/assistant");
    const assistant=page.locator(".assistant-page");
    await expect(assistant.getByRole("heading",{name:"What are you learning?"})).toBeVisible();
    await expect(assistant).toHaveCSS("background-color","rgb(37, 54, 47)");
    await expect(assistant).toHaveCSS("background-image", "none");
    await expect(assistant.locator(".composer")).toHaveCSS("background-color","rgb(243, 246, 237)");
    const mode=assistant.getByRole("group",{name:"Study assistant answer mode"});
    await mode.getByRole("button",{name:"Course sources",exact:true}).click();
    const draft=assistant.getByLabel("Draft question");
    await draft.fill("Explain BFS");
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:info.outputPath("assistant-empty.png"),fullPage:true,animations:"disabled"});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const emptyScan = await new AxeBuilder({page}).include(".assistant-page").withTags(["wcag2a","wcag2aa"]).analyze();
    expect(emptyScan.violations).toEqual([]);
    await assistant.getByRole("button",{name:"Send question"}).click();
    const answer=assistant.locator(".response").first();
    await expect(answer).toContainText(/BFS|Breadth-first search/,{timeout:20000});
    await expect(answer).toHaveCSS("background-color","rgb(243, 246, 237)");
    await expect(answer.locator(".source").first().getByRole("link")).toHaveAttribute("href","/learn?topic=0201");
    await expect(answer.locator(".answer-rating")).toBeVisible();
    const trail = answer.locator(".run-trail");
    if (await trail.isVisible()) {
      await answer.getByRole("button", { name: "Hide run activity" }).click();
      await expect(trail).toHaveCount(0);
    }
    await answer.getByRole("button", { name: "Inspect run" }).click();
    await expect(trail).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({path:info.outputPath("assistant-answer.png"),animations:"allow",timeout:10000});
    await assistant.getByRole("link",{name:"Workspace",exact:true}).click();
    await page.getByRole("button",{name:/Open journey guide/}).click();
    const guide=page.getByRole("region",{name:"Chat with Lowkey"});
    await expect(guide).toHaveCSS("background-color","rgb(37, 54, 47)");
    await expect(guide).toHaveCSS("background-image", "none");
    await expect(guide.getByRole("button",{name:"Ask & learn"})).toBeVisible();
    await expect(guide.getByLabel("Draft question")).toHaveCount(0);
    const chooser = await new AxeBuilder({page}).include(".journey-guide .guide-panel").withTags(["wcag2a","wcag2aa"]).analyze();
    expect(chooser.violations).toEqual([]);
    await guide.getByRole("button",{name:"Workspace help"}).click();
    await guide.getByLabel("Ask Lowkey").fill("How do I upload handwritten notes?");
    await guide.getByRole("button",{name:"Send guide question"}).click();
    await expect(guide).toContainText("Scan handwritten notes");
    await expect(guide.getByRole("link",{name:"Open notes and exam tools"})).toHaveAttribute("href","/exam");
    await page.screenshot({path:info.outputPath("lowkey-help.png"),animations:"allow",timeout:10000});
    await guide.getByRole("button",{name:"Ask & learn"}).click();
    await expect(guide.getByLabel("Draft question")).toBeVisible();
    const guideScan=await new AxeBuilder({page}).include(".journey-guide .guide-panel").withTags(["wcag2a","wcag2aa"]).analyze();
    expect(guideScan.violations).toEqual([]);
    const box=await guide.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x+box!.width).toBeLessThanOrEqual(width);
    await page.screenshot({path:info.outputPath("lowkey-study.png"),animations:"allow",timeout:10000});
    await guide.getByRole("button",{name:"Close journey guide"}).click();
    await expect(guide).toHaveCount(0);
  });
}
