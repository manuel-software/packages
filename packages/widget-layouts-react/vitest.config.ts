import { defineConfig } from "vitest/config";

// Unit tests only: e2e/ is Playwright (`pnpm run e2e`).
export default defineConfig({ test: { include: ["test/**/*.test.tsx"], environment: "happy-dom" } });
