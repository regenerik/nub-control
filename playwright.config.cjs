const { defineConfig } = require("@playwright/test");
module.exports = defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  use: {
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
    baseURL: "http://127.0.0.1:3294",
  },
  webServer: {
    command:
      "node node_modules/next/dist/bin/next dev --webpack -H 127.0.0.1 -p 3294",
    url: "http://127.0.0.1:3294",
    timeout: 150000,
    env: {
      NEXT_PUBLIC_API_URL: "https://api.example.test/test",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
