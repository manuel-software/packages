// The demo board in a real browser: drag, resize, reload, switch boards, scroll and narrow screens.
// SHOTS=<dir> also saves screenshots (phone and desktop, light and dark) for pull requests.
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 8034);
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${port}/`,
    trace: "off",
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 860 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: { command: `node demo/serve.mjs ${port}`, url: `http://localhost:${port}/`, reuseExistingServer: !process.env.CI },
});
