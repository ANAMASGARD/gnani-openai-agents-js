import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    setupFiles: ["./tests/offline.ts"],
    coverage: { include: ["src/**/*.ts"] },
    testTimeout: 8000,
  },
});
