import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Ключ и адрес модели для evals берутся из .env.local, как в playwright.config.ts.
// Файл не читаем вручную и не печатаем значения.
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: root },
      // Route импортирует "next/server", который без расширения не резолвится в Node.
      { find: /^next\/server$/, replacement: "next/server.js" },
    ],
  },
  test: {
    include: ["tests/evals/**/*.test.ts"],
    environment: "node",
    testTimeout: 600_000,
    hookTimeout: 600_000,
    fileParallelism: false,
  },
});
