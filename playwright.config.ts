import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./apps/web/tests/e2e",
  workers: 1,
  timeout: 150000,
  use: {
    channel: process.env.PW_CHANNEL || "chrome",
    baseURL: process.env.WEB_URL || "http://127.0.0.1:3303",
    trace: "retain-on-failure",
  },
  reporter: "list",
});
