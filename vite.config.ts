/// <reference types="vitest/config" />
import { defineConfig } from "vite";

// Relative base: the build works from any GitHub Pages sub-path.
export default defineConfig({
  base: "./",
  build: { target: "es2020", chunkSizeWarningLimit: 900 },
  test: { environment: "node", include: ["src/**/*.test.ts"] }
});
