import { expect, test } from "@playwright/test";
import { mockHosts } from "./mock";

// Server mode: the page's api/ answers, so the repo list comes from the server
// (discovery + the private sites file), GitHub calls go through /api/github with
// no token in the browser, and services show up or down.
test.beforeEach(async ({ page }) => {
  await mockHosts(page);
  await page.route("**/api/sites", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        sites: [
          { repo: "manuel-software/raycaster", name: "Raycaster", demo: "https://raycaster.manuel.software/demo/", docs: "https://raycaster.manuel.software/" },
          { repo: "manuel-software/notes", name: "Notes", docs: "https://notes.manuel.software/" },
        ],
        services: ["Analytics", "Git server"],
        problems: [],
      }),
    }),
  );
  await page.route("**/api/health", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        services: [
          { name: "Analytics", url: "https://stats.example.org/healthz", up: true, status: 200, ms: 84 },
          { name: "Git server", url: "https://git.example.org/", up: false, status: 0, ms: 5000 },
        ],
      }),
    }),
  );
  // The proxy: forward to the mocked GitHub API, and record what the browser sent.
  await page.route("**/api/github/**", async (route) => {
    const req = route.request();
    if (req.headers().authorization) return route.fulfill({ status: 400, body: "token sent from the browser" });
    const path = new URL(req.url()).pathname.replace(/^\/api\/github\//, "");
    const res = await page.evaluate(async (u) => {
      const r = await fetch(u, { headers: { authorization: "Bearer server" } });
      return { status: r.status, body: await r.text(), headers: Object.fromEntries(r.headers) };
    }, `https://api.github.com/${path}${new URL(req.url()).search}`);
    return route.fulfill({ status: res.status, body: res.body, headers: { "content-type": "application/json", ...res.headers } });
  });
});

// The proxy mock answers through page.evaluate; stop it cleanly when a test ends mid-refresh.
test.afterEach(async ({ page }) => page.unrouteAll({ behavior: "ignoreErrors" }));

test("repos come from the server, with no token in the browser", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "server");
  await expect(page.locator(".repo h2")).toHaveText(["Raycaster", "Notes"]);
  const r = page.locator(".repo", { has: page.getByRole("heading", { name: "Raycaster", exact: true }) });
  await expect(r.locator(".site")).toContainText("live = head");
  await expect(r.locator(".line .prs")).toHaveText("2 PRs");
  await expect(page.locator("#auth")).toContainText("GitHub: server token of octocat");
  expect(await page.evaluate(() => localStorage.getItem("board.tokens.v1"))).toBeNull();
});

test("services show up or down with the response time @mobile", async ({ page }) => {
  await page.goto("./");
  const list = page.locator("#services");
  await expect(list).toBeVisible();
  await expect(page.locator("#services-count")).toHaveText("1 down");
  await expect(list.locator(".service").first()).toContainText("up");
  await expect(list.locator(".service").first()).toContainText("200 · 84 ms");
  await expect(list.locator(".service").nth(1)).toContainText("down");
  await expect(list.locator(".service").nth(1)).toContainText("no answer");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("static build hides the services block", async ({ browser }) => {
  const page = await browser.newPage();
  await mockHosts(page);
  await page.goto("./");
  await expect(page.locator(".repo").first()).toBeVisible();
  await expect(page.locator("#services")).toBeHidden();
  await expect(page.locator("html")).not.toHaveAttribute("data-mode", "server");
  await page.close();
});
