import { test, expect } from "@playwright/test";

test("real Nova mesh mounts in launcher and one larger model in panel", async ({page}) => {
  await page.setViewportSize({width:390,height:850});
  await page.goto("/");
  const launcher = page.getByRole("button",{name:/Open journey guide/});
  const model = launcher.locator(".nova-sculpture");
  await expect(model).toHaveAttribute("data-renderer",/webgl|mesh-still/);
  await expect(model.locator("canvas").last()).toBeVisible();
  await launcher.click();
  const panel=page.getByRole("region",{name:"Chat with Nova"});
  const sculpture=panel.locator(".nova-sculpture");
  await expect(sculpture).toHaveAttribute("data-renderer",/webgl|mesh-still/);
  await expect(page.locator(".nova-sculpture")).toHaveCount(1);
  await page.screenshot({path:"/tmp/cortex-nova-3d-mobile.png",animations:"disabled"});
  await panel.getByRole("button",{name:"Close journey guide"}).click();
  await expect(launcher.locator(".nova-sculpture")).toHaveAttribute("data-renderer",/webgl|mesh-still/);
});

test("Nova still works with unavailable WebGL and reduced motion", async ({page}) => {
  await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,id:string,...args:unknown[]){
      if(id==="webgl"||id==="webgl2"||id==="experimental-webgl") return null;
      return Reflect.apply(get,this,[id,...args]);
    } as typeof get;
  });
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  const launcher=page.getByRole("button",{name:/Open journey guide/});
  await expect(launcher.locator(".nova-sculpture")).toHaveAttribute("data-renderer","mesh-still");
  await launcher.click();
  const panel=page.getByRole("region",{name:"Chat with Nova"});
  await expect(panel.locator(".nova-sculpture")).toHaveAttribute("data-renderer","mesh-still");
  await panel.getByRole("button",{name:"What is CORTEX?"}).click();
  await expect(panel).toContainText("academic workspace");
});
