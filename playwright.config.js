import { defineConfig, devices } from "@playwright/test";

const port = 4173;

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: !!process.env.CI,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://localhost:" + port,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
  },
  webServer: {
    command: "python3 -m http.server " + port,
    url: "http://localhost:" + port,
    reuseExistingServer: !process.env.CI,
  },
});
