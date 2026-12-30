import { expect, test } from "@playwright/test";

// An archived success and cancellation exercise data not reliably produced by a fast local live run.
test("a saved answer shows only its own observed activity and source passages", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  const conversation = "53dc44a4-f54f-47f1-b64a-85736ac50ca7";
  const first = "080d2a71-7360-4706-ac70-96a3f014d262";
  const second = "7674a364-fd0a-4fb4-8178-37eb56eabe15";
  const thread = {id:conversation,title:"Archived examples",updated_at:"2026-01-01T06:00:00Z"};
  await page.route("**/api/v1/**", async route => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/api\/v1\//,"");
    let json: unknown = {};
    if (path === "auth/me") json = {id:"fixture-account"};
    else if (path === "profile") json = {language:"en",locale:"en"};
    else if (path === "catalog") json = {graph:{nodes:[]}};
    else if (path === "ai/status") json = {state:"disabled"};
    else if (path === "cram/subjects") json = [];
    else if (path === "conversations") json = [thread];
    else if (path === "conversations/" + conversation) json = {...thread,messages:[
      {id:1,run_id:first,role:"assistant",body:"First result",mode:"lexical",language:"en",status:"completed",components:[
        {type:"comparison",schema_version:1,rows:[["FIFO","First in, first out"],["LIFO","Last in, first out"]]},
        {type:"sources",schema_version:1,sources:[{id:"source1",title:"Queues",section:"Definition",subject_id:"CS101",topic_id:"queues",page:2,version:1,excerpt:"A single-line source must not disappear."}]}
      ]},
      {id:2,run_id:second,role:"assistant",body:"Stopped.",mode:"workspace",language:"en",status:"cancelled",components:[]}
    ]};
    else if (path.endsWith("/events")) {
      const success=path.includes(first), run_id=success?first:second;
      json = [
        {kind:"run.started",summary:"Request accepted",payload:{},status:"running"},
        ...(success?[{kind:"retrieval.completed",summary:"Retrieved enrolled passages",payload:{count:1},status:"running"}]:[]),
        {kind: success?"run.completed":"run.cancelled",summary:success?"Response saved":"Run stopped",payload:{},status:success?"completed":"cancelled"},
      ].map((e,i)=>({...e,run_id,seq:i+1,created_at:"2026-01-01T06:00:00Z"}));
    }
    await route.fulfill({json});
  });
  await page.goto("/assistant");
  await page.getByText("Conversation history").click();
  await page.getByRole("button",{name:"Archived examples"}).click();
  const replies=page.locator(".response");
  await expect(replies).toHaveCount(2);
  await expect(replies.first().getByLabel("Topic comparison")).toContainText("First in, first out");
  await expect(replies.first().getByRole("blockquote")).toHaveText("A single-line source must not disappear.");
  await expect(replies.first().getByLabel("Source passages")).toContainText("CS101 · Synthetic course · v1 · p. 2");
  await replies.first().getByRole("button",{name:"Inspect run"}).click();
  await expect(replies.first().getByLabel("Observed steps")).toContainText("1 match");
  await replies.last().getByRole("button",{name:"Inspect run"}).click();
  await expect(replies.first().getByLabel("Run activity")).toHaveCount(0);
  const stopped=replies.last().getByLabel("Run activity");
  await expect(stopped).toContainText("Stopped");
  await expect(stopped).not.toContainText(/Course search|Saved|References checked/);
  await stopped.getByText(/Execution events/).click();
  await expect(stopped.getByText("Run stopped")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
