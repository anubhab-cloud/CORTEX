import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const groups = [
  ["01","Intelligent Agents",[["0101","Agent architecture","Policy",""],["0102","PEAS","Performance measure","0101"],["0103","Environment types","Observability","0102"]]],
  ["02","Problem Solving",[["0201","Breadth-first search (BFS)","FIFO queue","0101"],["0202","Depth-first search (DFS)","Stack","0201"],["0203","Uniform Cost Search","Path cost","0201"],["0204","A* search","Heuristic","0203"]]],
  ["03","Knowledge Representation",[["0301","Propositional logic","Conjunction","0101"],["0302","Knowledge bases","Entailment","0301"]]],
  ["04","First-Order Logic",[["0401","Predicates","Arity","0302"],["0402","Quantifiers","Witness","0401"],["0403","Unification and inference","Substitution","0402"]]],
  ["05","Classical Planning",[["0501","States and goals","State","0302"],["0502","Planning operators","Operator","0501"],["0503","Planning graphs","Graph","0502"]]],
  ["06","Sets and graphs",[["0601","Sets","Membership",""],["0602","Graphs","Vertex","0601"]]],
] as const;
const items = groups.flatMap(([module_id,, entries]) => entries.map(([id,title,term,source]) => ({id,title,term,source,module_id,subject_id:module_id==="06"?"DM101":"AI101"})));

for (const width of [390,1500]) {
  test("Learn board preserves real navigation, progress, filters and bookmarks at "+width,async ({page})=>{
    await page.setViewportSize({width,height:width===390?920:1305});
    await page.emulateMedia({colorScheme:width===390?"dark":"light",reducedMotion:"reduce"});
    let bookmarks:string[]=[];
    const mutations:string[]=[];
    await page.route("**/api/v1/**",async route=>{
      const path=new URL(route.request().url()).pathname.replace(/^.*\/api\/v1\//,"");
      let json:unknown={};
      if(path==="auth/me")json={id:"fixture-student",role:"student",email:"student@example.test"};
      else if(path==="profile")json={name:"Taylor",locale:"en",language:"en",subjects:["AI101","DM101"],branch:"Computer Science",semester:5,goal:"Study search",minutes:45,show_activity:true,exams:[]};
      else if(path==="catalog")json={subjects:[{id:"AI101",title:"Artificial Intelligence",description:"From intelligent agents to planning in a constrained world."},{id:"DM101",title:"Discrete Mathematics",description:"A short companion subject on sets and graphs."}],courses:[],modules:groups.map(([id,title])=>({id,title,subject_id:id==="06"?"DM101":"AI101"})),resources:items.map(t=>({id:"r"+t.id,topic_id:t.id,title:t.term+" · recall card",body:"Recall practice"})),graph:{nodes:items.map(({id,title,module_id,subject_id})=>({id,title,module_id,subject_id})),edges:items.filter(t=>t.source).map(t=>({source:t.source,target:t.id}))}};
      else if(path==="dashboard")json={progress:items.map(t=>({topic_id:t.id,completed:false,revision:false,difficult:false,status:"Not started",accessed_at:null,attempts:0})),summary:{completed:0,total:17,percentage:0},activity:[],notes:[],bookmarks,last_topic:null};
      else if(path.startsWith("bookmarks/")) {const id=path.split("/")[1],method=route.request().method();mutations.push(method+" "+id);bookmarks=method==="PUT"?[...bookmarks,id]:bookmarks.filter(r=>r!==id);json={};}
      else if(path==="topics/0101")json={definition:"An agent acts through actuators.",example:"A sensor reads a wall.",diagram:["Sensor","Policy","Actuator"],question:"Which component acts?",choices:["Sensor","Actuator"],term:"Policy"};
      else if(path==="conversations"||path==="rooms"||path==="cram/subjects")json=[];
      else if(path==="ai/status")json={state:"disabled"};
      await route.fulfill({json});
    });
    await page.goto("/learn?subject=AI101");
    await expect(page.getByRole("heading",{name:"Artificial Intelligence",exact:true})).toBeVisible();
    await expect(page.getByRole("progressbar",{name:"Subject topic completion"})).toHaveAttribute("max","15");
    await expect(page.getByText("0 / 15 topics",{exact:true})).toBeVisible();
    await expect(page.getByRole("link",{name:"Start with Agent architecture"})).toHaveAttribute("href","/learn?topic=0101");
    const board=page.locator(".learn-board");
    await expect(page.locator("#study-main")).toHaveCSS("background-color","rgb(37, 54, 47)");
    await expect(page.locator("#study-main")).toHaveCSS("background-image","none");
    await expect(board.locator(".learn-topic").first()).toHaveCSS("box-shadow", /rgb\(7, 17, 13\)/);
    await expect(board.locator(".learn-unit[open]")).toHaveCount(1);
    await expect(board.locator(".learn-unit[open] .learn-topic")).toHaveCount(3);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const scan=await new AxeBuilder({page}).include(".learn-board").withTags(["wcag2a","wcag2aa"]).analyze();
    expect(scan.violations).toEqual([]);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:`qa-temp/learn-${width}.png`,fullPage:true,animations:"disabled"});
    const bookmark=page.getByRole("checkbox",{name:"Bookmark Policy"});
    await bookmark.click();
    await expect(bookmark).toBeChecked();
    await bookmark.click();
    await expect(bookmark).not.toBeChecked();
    expect(mutations).toEqual(["PUT r0101","DELETE r0101"]);
    const other=board.locator("summary").filter({hasText:"Problem Solving"});
    await other.click();
    await expect(page.getByRole("link",{name:"Breadth-first search (BFS)",exact:true})).toBeVisible();
    const search=page.getByLabel("Filter lessons");
    await search.fill("FIFO");
    await expect(board.locator(".learn-topic")).toHaveCount(1);
    await expect(page.getByRole("link",{name:"Breadth-first search (BFS)",exact:true})).toBeVisible();
    await page.getByLabel("Progress filter").selectOption("Completed");
    await expect(page.getByText("No matching topics.")).toBeVisible();
    await page.getByRole("button",{name:"Clear filters"}).click();
    await page.getByRole("link",{name:"DM101 Discrete Mathematics"}).click();
    await expect(page.getByRole("heading",{name:"Discrete Mathematics",exact:true})).toBeVisible();
    await expect(page.getByRole("progressbar",{name:"Subject topic completion"})).toHaveAttribute("max","2");
    await page.getByRole("link",{name:"AI101 Artificial Intelligence"}).click();
    await page.getByRole("link",{name:"Agent architecture",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Agent architecture",exact:true})).toBeVisible();
    await expect(page.getByRole("button",{name:"Mark complete",exact:true})).toBeVisible();
  });
}
