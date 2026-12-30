import { expect, test, type Page } from "@playwright/test";

const shots = process.env.SHOTS;
const snap = async (page: Page, name: string, project: string) => {
  if (!shots) return;
  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => document.documentElement.classList.toggle("dark", t === "dark"), theme);
    await page.screenshot({ path: `${shots}/${name}-${project}-${theme}.png` });
  }
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
};

const widget = (page: Page, title: string) =>
  page.locator(".react-grid-item").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
const status = (page: Page) => page.getByLabel("Status");
const box = async (page: Page, title: string) => (await widget(page, title).boundingBox())!;
const drag = async (page: Page, from: { x: number; y: number }, by: { x: number; y: number }) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 12 });
  await page.mouse.up();
};
const storedBreakpoints = (page: Page) =>
  page.evaluate(() =>
    Object.values(localStorage)
      .map((value) => JSON.parse(value) as { id?: string; layouts?: object })
      .filter((board) => board.id === "sales")
      .flatMap((board) => Object.keys(board.layouts ?? {})),
  );

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.goto("/");
  await expect(widget(page, "Visits")).toBeVisible();
  await expect(status(page)).toHaveText("saved");
});
test.afterEach(() => expect(errors).toEqual([]));

test("a dragged and a resized widget are still there after a reload", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "one column: nothing to move sideways");
  await snap(page, "board", info.project.name);

  const memo = await box(page, "Memo");
  await drag(page, { x: memo.x + 60, y: memo.y + 15 }, { x: -memo.x, y: 0 });
  await expect.poll(async () => (await box(page, "Memo")).x).toBeLessThan(memo.x - 200);

  const visits = await box(page, "Visits");
  await drag(page, { x: visits.x + visits.width - 6, y: visits.y + visits.height - 6 }, { x: -220, y: 60 });
  await expect.poll(async () => (await box(page, "Visits")).width).toBeLessThan(visits.width - 150);
  await expect(status(page)).toHaveText("saved");
  await page.waitForTimeout(300);
  const after = [await box(page, "Memo"), await box(page, "Visits")];
  await snap(page, "rearranged", info.project.name);

  await page.reload();
  await expect(widget(page, "Visits")).toBeVisible();
  await page.waitForTimeout(300);
  expect([await box(page, "Memo"), await box(page, "Visits")]).toEqual(after);
});

test("typing then switching boards at once keeps the text", async ({ page }) => {
  await page.getByRole("textbox", { name: "Memo" }).fill("Call Ada");
  await page.getByRole("button", { name: "team" }).click();
  await expect(page.getByRole("textbox", { name: "Memo" })).toHaveValue("Drag a title. Pull a corner.");
  await page.getByRole("button", { name: "sales" }).click();
  await expect(page.getByRole("textbox", { name: "Memo" })).toHaveValue("Call Ada");
});

test("typing then closing the page at once keeps the text", async ({ page }) => {
  await page.getByRole("textbox", { name: "Memo" }).fill("Last words");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Memo" })).toHaveValue("Last words");
});

test("widgets are added and removed", async ({ page }) => {
  await page.getByRole("button", { name: "Add chart" }).click();
  await expect(widget(page, "New chart")).toHaveCount(1);
  await page.getByRole("button", { name: "Remove New chart" }).click();
  await expect(widget(page, "New chart")).toHaveCount(0);
});

test("only widgets near the window are drawn", async ({ page }, info) => {
  const june = widget(page, "June").locator(".widget");
  await expect(june).toHaveAttribute("data-drawn", "false");
  await june.scrollIntoViewIfNeeded();
  await expect(june).toHaveAttribute("data-drawn", "true");
  await expect(widget(page, "Visits").locator(".widget")).toHaveAttribute("data-drawn", "false");
  await page.waitForTimeout(300);
  await snap(page, "scrolled", info.project.name);
});

test("a narrow window gets its own layout without saving one", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId("grid")).toHaveAttribute("data-breakpoint", "xxs");
  await expect.poll(async () => (await box(page, "Memo")).width).toBeGreaterThan(330);
  await page.waitForTimeout(800);
  expect(await storedBreakpoints(page)).toEqual(["lg"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await snap(page, "narrow", info.project.name);
});
