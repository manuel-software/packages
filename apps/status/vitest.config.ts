import { defineConfig } from "vitest/config";

// Unit tests for the server functions (server/). The page itself is tested with Playwright (e2e/).
export default defineConfig({ test: { include: ["test/**/*.test.ts"] } });
