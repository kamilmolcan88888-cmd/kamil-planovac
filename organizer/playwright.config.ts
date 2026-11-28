import { defineConfig, devices } from "@playwright/test";

// E2E tests need a running Postgres with migrations applied (npm run db:up && npm run db:migrate)
// and a production build (npm run build). Run: npm run test:e2e
const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    // Pre-installed browser in some environments (e.g. cloud containers).
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : undefined,
  },
  projects: [{ name: "mobile", use: { ...devices["Pixel 7"], locale: "sk-SK", timezoneId: "Europe/Berlin" } }],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
