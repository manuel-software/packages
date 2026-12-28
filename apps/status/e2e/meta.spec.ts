import { expect, test } from "@playwright/test";

// The board sits behind a login, so it carries no link-preview card and asks
// search engines to stay out. Icons still work for the home screen.
test("page is noindex, titled, with icons and a manifest", async ({ page }) => {
  await page.goto("./");
  await expect(page).toHaveTitle("Status · manuel.software");
  const get = (sel: string, attr: string) => page.locator(sel).first().getAttribute(attr);
  expect(await get('meta[name="robots"]', "content")).toBe("noindex, nofollow");
  expect(await page.locator('meta[property^="og:"]').count()).toBe(0);
  expect(await get('link[rel~="icon"]', "href")).toBeTruthy();
  expect(await get('link[rel="apple-touch-icon"]', "href")).toBeTruthy();
  const manifest = await (await page.request.get("manifest.webmanifest")).json();
  expect(manifest.name).toBe("Status");
});

test("colours come from the shared design tokens", async ({ page }) => {
  await page.goto("./");
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe("rgb(244, 244, 241)");
  const css = await page.locator("style").first().textContent();
  expect(css).toContain("@manuel-software/tokens");
});
