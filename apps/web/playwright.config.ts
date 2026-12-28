import { defineConfig, devices } from '@playwright/test';

/** Smoke tests against a production build: run `npm run build` first. */
const PORT = Number(process.env.E2E_PORT ?? 3200);

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx next start -p ${PORT}`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    // Dummy values so the auth forms render instead of the "belum tersedia"
    // card: /masuk and /lupa-password gate on sync+email being configured.
    // Nothing here is reachable or real; the auth specs never submit past
    // the Turnstile step, so no database or mail call is made.
    env: {
      DATABASE_URL: 'postgres://e2e:e2e@localhost:5432/e2e',
      BETTER_AUTH_SECRET: 'e2e-only-secret-at-least-32-characters',
      BETTER_AUTH_URL: `http://localhost:${PORT}`,
      IRIS_EMAIL_API_URL: 'http://localhost:9',
      IRIS_EMAIL_API_KEY: 'e2e-only',
    },
  },
});
