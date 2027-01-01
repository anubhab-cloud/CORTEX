import { expect, test } from "@playwright/test";

test("Exam and Live board preserve accessible controls on phone and desktop", async ({ page }) => {
  const account = {id:"exam-live-design", email:"design@example.test", role:"student"};
  const profile = {
    name:"Taylor", university:"Synthetic", branch:"CSE", semester:5,
    exams:[], minutes:45, language:"en", locale:"en", subjects:["AI101"],
    show_activity:false,
  };
  const topic = {id:"0201", title:"Breadth-first search", subject_id:"AI101", module_id:"M2"};
  let coachCalls=0;
  await page.route("**/api/v1/**", async route=>{
    const method=route.request().method();
    const path=new URL(route.request().url()).pathname.split("/api/v1/")[1];
    if(method==="OPTIONS") {
      await route.fulfill({status:204,headers:{
        "Access-Control-Allow-Origin":new URL(page.url()).origin,
        "Access-Control-Allow-Credentials":"true",
        "Access-Control-Allow-Headers":"*",
        "Access-Control-Allow-Methods":"GET, POST, PUT, DELETE, OPTIONS",
      }});
      return;
    }
    let json:unknown={};
    if(path==="auth/me")json=account;
    else if(path==="profile")json=profile;
    else if(path==="catalog")json={subjects:[{id:"AI101",title:"Artificial Intelligence"}],modules:[],resources:[],graph:{nodes:[topic],edges:[]}};
    else if(path==="dashboard")json={progress:[{topic_id:"0201",completed:false,revision:false,difficult:false}],summary:{completed:0,total:1,percentage:0},activity:[],notes:[],bookmarks:[],last_topic:null};
    else if(path==="system/status")json={application:"healthy",database:"connected",ai:"configured"};
    else if(path==="quizzes/active")json=null;
    else if(path==="cram/subjects")json=[{id:"private-subject",title:"Data structures",syllabus:"BFS"}];
    else if(path==="live/status"||path==="vision/status"||path==="documents/ocr/status"||path==="handwriting/status")json={ready:false};
    else if(path==="ai/status")json={state:"configured",general_ai_ready:true,retrieval:"local",chunks:8,model:"fixture"};
    else if(path==="live/session"||path==="vision/analyze"||path==="documents/ocr"){coachCalls++;json={};}
    else if(["plans","quizzes/attempts","analytics/learning","documents","conversations","rooms","cram/subjects/private-subject/sources","cram/subjects/private-subject/evidence"].includes(path))json=[];
    await route.fulfill({json});
  });
  for (const width of [390,1440]) {
    await page.setViewportSize({width,height:1000});
    await page.emulateMedia({colorScheme:width===390?"dark":"light",reducedMotion:"reduce"});
    await page.goto("/exam");
    await expect(page.getByRole("heading",{name:"Exam preparation",exact:true})).toBeVisible();
    await expect(page.getByRole("heading",{name:"Last-day exam prep",exact:true})).toBeVisible();
    await expect(page.getByLabel("Subject name")).toBeVisible();
    await expect(page.getByRole("button",{name:"Create private subject"})).toBeVisible();
    await expect(page.getByRole("heading",{name:"Study plan",exact:true})).toBeVisible();
    await expect(page.getByRole("heading",{name:"Practice quiz",exact:true})).toBeVisible();
    await expect(page.getByRole("heading",{name:"Text viva",exact:true})).toBeVisible();
    expect(await page.locator(".exam-center").evaluate(el=>getComputedStyle(el).backgroundColor)).toBe("rgb(37, 54, 47)");
    await expect(page.locator(".exam-center")).toHaveCSS("background-image","none");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:test.info().outputPath("exam-"+width+".png"),animations:"disabled"});
    await page.goto("/live");
    await expect(page.getByRole("heading",{name:"Live studio",exact:true})).toBeVisible();
    const draft=page.getByLabel("Browser voice draft");
    await expect(draft).toBeVisible();
    await draft.fill("Explain BFS");
    await expect(page.getByRole("link",{name:/Review transcript in assistant/})).toHaveAttribute("href","/assistant");
    await page.locator(".live-provider > summary").click();
    await expect(page.getByRole("button",{name:"Start voice",exact:true})).toBeDisabled();
    await expect(page.getByRole("heading",{name:"Visual teaching canvas",exact:true})).toBeVisible();
    await expect(page.getByRole("heading",{name:"Private notes library",exact:true})).toBeVisible();
    await expect(page.getByLabel("PDF file")).toBeVisible();
    expect(await page.locator(".live-center").evaluate(el=>getComputedStyle(el).backgroundColor)).toBe("rgb(37, 54, 47)");
    await expect(page.locator(".live-center")).toHaveCSS("background-image","none");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:test.info().outputPath("live-"+width+".png"),animations:"disabled"});
  }
  expect(coachCalls).toBe(0);
});
