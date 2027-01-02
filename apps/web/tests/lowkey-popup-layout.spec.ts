import { expect, test } from "@playwright/test";

for (const [width, height] of [[660,915],[390,850],[320,568]]) {
  test(`Lowkey transcript and composer stay separate at ${width}×${height}`, async ({page}) => {
    await page.setViewportSize({width,height});
    const messages: Record<string, unknown>[] = [];
    let sends = 0;
    const add = (question: string, run: string) => {
      messages.push({id:run+"-q",role:"user",body:question,run_id:run});
      messages.push({id:run+"-a",role:"assistant",body:Array.from({length:9}, (_,i)=>`Section ${i+1}. This is a synthetic academic explanation about stepwise search and graph traversal. The evidence describes frontier processing and repeated exploration.\n\n`).join("")+"Final visible answer marker.",mode:"Local search",status:"completed",language:"en",components:[],run_id:run});
    };
    for(let i=0;i<3;i++) add("Fixture question "+i,"run-"+i);
    await page.route("**/api/v1/**", async route => {
      const path = new URL(route.request().url()).pathname.replace(/^.*\/api\/v1\//,"");
      let json: unknown = {};
      if(path==="auth/me") json={id:"lowkey-popup-fixture",role:"student"};
      else if(path==="profile") json={name:"Taylor",locale:"en",language:"en",subjects:["AI101"],branch:"CSE",semester:5,minutes:30,goal:"Review search",exams:[],show_activity:false};
      else if(path==="catalog") json={courses:[],modules:[],subjects:[{id:"AI101",title:"Artificial Intelligence"}],resources:[],graph:{nodes:[{id:"0201",title:"Breadth-first search",subject_id:"AI101"}],edges:[]}};
      else if(path==="dashboard") json={progress:[],summary:{completed:0,total:1,percentage:0},last_topic:null,notes:[],bookmarks:[],activity:[]};
      else if(path==="conversations") json=[{id:"fixture",title:"Long test conversation"}];
      else if(path==="conversations/fixture") json={messages};
      else if(path==="cram/subjects"||path==="rooms") json=[];
      else if(path==="ai/status") json={state:"disabled",general_ai_ready:false};
      else if(path==="chat/stream") {
        const data=route.request().postDataJSON();
        expect(data.general_ai).toBe(false);
        sends++;
        add(data.question,data.request_id);
        await route.fulfill({contentType:"text/event-stream",body:`data: ${JSON.stringify({seq:1,run_id:data.request_id,status:"completed",kind:"run.completed",summary:"Complete",payload:{}})}\n\n`});
        return;
      }
      await route.fulfill({json});
    });
    await page.goto("/workspace");
    await page.getByRole("button",{name:/Open journey guide/}).click();
    const panel=page.getByRole("region",{name:"Chat with Lowkey"});
    const chooser=await panel.boundingBox();
    expect(chooser!.height).toBeLessThan(175);
    await panel.getByRole("button",{name:"Ask & learn"}).click();
    const transcript=panel.getByRole("region",{name:"Study conversation"});
    const composer=panel.locator(".chat-popup-composer");
    const header=panel.locator(".guide-head");
    const mode=panel.getByRole("group",{name:"Lowkey mode"});
    const draft=panel.getByRole("textbox",{name:"Draft question"});
    const send=panel.getByRole("button",{name:"Send question"});
    await panel.locator(".chat-history summary").click();
    await panel.getByRole("button",{name:"Long test conversation"}).click();
    await expect(transcript.getByText("Final visible answer marker.",{exact:false}).last()).toBeVisible();
    const h0=(await header.boundingBox())!, m0=(await mode.boundingBox())!, c0=(await composer.boundingBox())!, r0=(await transcript.boundingBox())!;
    expect(r0.y+r0.height).toBeLessThanOrEqual(c0.y+1);
    console.log({width,composer:c0,transcript:r0,send:await send.boundingBox(),composerScroll:await composer.evaluate(el=>({height:el.clientHeight,scrollHeight:el.scrollHeight}))});
    expect(m0.y+m0.height).toBeLessThanOrEqual(r0.y+1);
    expect(c0.y+c0.height).toBeLessThanOrEqual((await panel.boundingBox())!.y+(await panel.boundingBox())!.height);
    expect(await transcript.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
    await transcript.evaluate(el=>el.scrollTop=el.scrollHeight);
    const topBefore=await transcript.evaluate(el=>el.scrollTop);
    expect(topBefore).toBeGreaterThan(0);
    await transcript.hover();
    await page.mouse.wheel(0,-400);
    await expect.poll(()=>transcript.evaluate(el=>el.scrollTop)).toBeLessThan(topBefore);
    expect((await header.boundingBox())!.y).toBeCloseTo(h0.y,0);
    expect((await mode.boundingBox())!.y).toBeCloseTo(m0.y,0);
    expect((await composer.boundingBox())!.y).toBeCloseTo(c0.y,0);
    await draft.fill("A synthetic follow-up");
    await send.click();
    await expect.poll(()=>sends).toBe(1);
    await expect(transcript.getByText("A synthetic follow-up",{exact:true})).toBeVisible();
    await expect(draft).toHaveValue("");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    expect(await transcript.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    expect(await composer.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);

    // Switching to Workspace help retains its separate log and form.
    await panel.getByRole("button",{name:"Workspace help"}).click();
    const log=panel.getByRole("log",{name:"Guide conversation"});
    const guideInput=panel.getByLabel("Ask Lowkey");
    for(let i=0;i<4;i++) {
      await guideInput.fill("Where should I start?");
      await panel.getByRole("button",{name:"Send guide question"}).click();
    }
    const logBox=(await log.boundingBox())!, inputBox=(await panel.locator(".guide-input").boundingBox())!;
    expect(logBox.y+logBox.height).toBeLessThanOrEqual(inputBox.y+1);
    expect(await log.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
    expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  });
}
