// Tests run against the fixture build (`node build.mjs --fixtures`) served from
// dist/, with every git host and site mocked (e2e/mock.ts) so they need no
// tokens. After a deploy, SITE_URL points them at the live board and
// EXPECT_SHA checks it serves the deployed commit.
import { defineConfig, devices } from "@playwright/test";

const live = process.env.SITE_URL;
const port = Number(process.env.PORT ?? 8010);
export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.ts",
  timeout: 30_000,
  retries: live ? 2 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: live ? live.replace(/\/?$/, "/") : `http://localhost:${port}/`,
    trace: "off",
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 860 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
    { name: "iphone", use: { ...devices["iPhone 14"], browserName: "chromium" }, grep: /@mobile/ },
  ],
  webServer: live
    ? undefined
    : { command: `node serve.mjs ${port}`, url: `http://localhost:${port}/`, reuseExistingServer: !process.env.CI },
});
