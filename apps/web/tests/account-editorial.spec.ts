import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const width of [390, 1440]) {
  test(`account entrance at ${width}: truthful guidance, keyboard, mobile sizing and form behavior`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light", reducedMotion: "reduce" });
    await page.route("**/api/v1/auth/me", (route) => route.fulfill({status:401,json:{message:"Request failed"}}));
    await page.route("**/api/v1/auth/options", (route) => route.fulfill({json:{google:true,email_verification:false,email_reset:false}}));
    let submitted = false;
    await page.route("**/api/v1/auth/login", async (route) => {
      expect(route.request().postDataJSON()).toEqual({email:"student@example.test",password:"synthetic-password"});
      submitted = true;
      await route.fulfill({status:401,json:{message:"Synthetic incorrect password"}});
    });
    await page.goto("/workspace");
    await expect(page.getByRole("button",{name:"Continue with Google"})).toBeEnabled();
    await page.getByRole("button",{name:"Sign in",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Sign in",exact:true})).toBeVisible();
    await expect(page.getByText("Protected academic preview.",{exact:false})).toHaveCount(0);
    await expect(page.getByRole("link",{name:"Reset by email"})).toHaveCount(0);
    await expect(page.getByLabel("Email",{exact:true})).toHaveAttribute("autocomplete","username");
    await expect(page.getByLabel("Password",{exact:true})).toHaveAttribute("autocomplete","current-password");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const scan = await new AxeBuilder({page}).include(".account-entry-bar").include(".account-entry-layout").withTags(["wcag2a","wcag2aa"]).analyze();
    expect(scan.violations).toEqual([]);
    await page.screenshot({path:`qa-temp/signin-${width}.png`,fullPage:true,animations:"disabled"});
    await page.getByLabel("Email",{exact:true}).fill("student@example.test");
    await page.getByLabel("Password",{exact:true}).fill("synthetic-password");
    await page.getByRole("button",{name:"Show typed characters"}).click();
    await expect(page.getByLabel("Password",{exact:true})).toHaveAttribute("type","text");
    await page.getByRole("button",{name:"Hide typed characters"}).click();
    await expect(page.getByLabel("Password",{exact:true})).toHaveAttribute("type","password");
    await page.getByRole("button",{name:"Sign in",exact:true}).click();
    await expect(page.locator(".account-ticket").getByRole("alert")).toBeVisible();
    expect(submitted).toBeTruthy();
    await page.getByRole("button",{name:"Reset password",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Reset password",exact:true})).toBeVisible();
    await expect(page.getByLabel("Recovery code",{exact:true})).toBeVisible();
    await expect(page.getByLabel("New password",{exact:true})).toHaveAttribute("autocomplete","new-password");
    await expect(page.getByLabel("Email",{exact:true})).toHaveValue("student@example.test");
  });
}
