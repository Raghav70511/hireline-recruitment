import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
process.env.E2E_PASSWORD ??= randomUUID();
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://127.0.0.1:5174",
    launchOptions: {
      executablePath:
        process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
    },
  },
  webServer: [
    {
      command: "cd ../backend && .venv/bin/python -m tests.browser_server",
      url: "http://127.0.0.1:8045/api/health/",
      env: {
        DEMO_PASSWORD: process.env.E2E_PASSWORD,
        GROQ_API_KEY:
          process.env.HIRELINE_LIVE_GROQ === "1"
            ? (process.env.GROQ_API_KEY ?? "")
            : "",
      },
      gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
    },
    {
      command: "npm run dev -- --host 127.0.0.1 --port 5174 --strictPort",
      url: "http://127.0.0.1:5174",
      env: { HIRELINE_API_TARGET: "http://127.0.0.1:8045" },
    },
  ],
});
