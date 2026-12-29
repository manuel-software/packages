import { expect, test, type Page } from "@playwright/test";

const shots = process.env.SHOTS;
const snap = async (page: Page, name: string, project: string) => {
  if (!shots) return;
  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => document.documentElement.classList.toggle("dark", t === "dark"), theme);
    await page.screenshot({ path: `${shots}/${name}-${project}-${theme}.png`, fullPage: name !== "notices" });
  }
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
};

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body[data-ready=true]")).toBeVisible();
});

test("a bad signup is stopped with hints, a good one posts in the background", async ({ page }, info) => {
  await page.getByLabel("Username").fill("ada.l");
  await page.getByLabel("Email").fill("ada@example");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page.getByLabel("Username")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#username-hint")).toHaveText(/No dots, dashes or spaces/);
  await expect(page.locator("#password-hint")).toHaveClass(/invalid/);
  await expect(page.getByLabel("Username")).toBeFocused();
  await snap(page, "signup-problems", info.project.name);

  await page.getByLabel("Username").fill("ada_l");
  await page.getByLabel("Email").fill("ada@example.org");
  await page.getByLabel("Password").fill("longer123");
  await page.getByLabel("Email").click(); // leaving Password checks it again
  await expect(page.locator("#password-hint")).not.toHaveClass(/invalid/);
  await expect(page.locator("#password-hint")).toHaveText(/8 or more characters/);
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page.locator(".ms-notice-success")).toHaveText(/Check ada@example.org/);
  expect(page.url()).toMatch(/\/$/); // no new page loaded
  await page.evaluate(() => (window as unknown as { notify: (t: string, o: object) => void }).notify("The server is not answering.", { tone: "error" }));
  await snap(page, "notices", info.project.name);
});

test("the gallery loads more pages without doubles, and their forms work", async ({ page }, info) => {
  await page.locator("#more").scrollIntoViewIfNeeded();
  await expect(page.locator("#gallery > li")).toHaveCount(5); // page 2 once the link is in view
  // Scrolling the link into view may already load page 3; more() does nothing once done.
  await expect
    .poll(async () => {
      await page.evaluate(() => (window as unknown as { gallery: { more(): Promise<void> } }).gallery.more());
      return page.locator("#more").textContent();
    })
    .toBe("That's everything");
  await expect(page.locator("#gallery > li")).toHaveCount(8); // 5 was on both pages, shown once
  const keys = await page.locator("#gallery > li").evaluateAll((els) => els.map((e) => e.getAttribute("data-key")));
  expect(keys).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
  const last = page.locator("#gallery > li").last();
  await last.getByRole("button", { name: "Like" }).click();
  await expect(last.locator(".likes")).toHaveText(/^\d+ likes$/);
  await expect(last.locator(".likes")).not.toHaveText("8 likes"); // the server's count, not the page's
  await page.evaluate(() => window.scrollTo(0, 0));
  await snap(page, "gallery", info.project.name);
});
