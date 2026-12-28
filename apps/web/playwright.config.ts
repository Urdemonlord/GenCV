import { defineConfig, devices } from '@playwright/test';

/** Smoke tests against a production build: run `npm run build` first. */
const PORT = Number(process.env.E2E_PORT ?? 3200);
const AUTH_PORT = Number(process.env.E2E_AUTH_PORT ?? 3201);

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /auth-form\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Auth specs run against their own server instance below: the forms
      // only render when sync+email look configured, but that same config
      // makes the editor demand an account, which the guest smoke flow
      // must not see. Two ports, one build, no shared state.
      name: 'auth',
      testMatch: /auth-form\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: `http://localhost:${AUTH_PORT}`,
      },
    },
  ],
  webServer: [
    {
      command: `npx next start -p ${PORT}`,
      port: PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `npx next start -p ${AUTH_PORT}`,
      port: AUTH_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      // Dummy values so the auth forms render instead of the "belum
      // tersedia" card: /masuk and /lupa-password gate on sync+email being
      // configured. Nothing here is reachable or real; the auth specs
      // never submit past the Turnstile step, so no database or mail call
      // is made.
      env: {
        DATABASE_URL: 'postgres://e2e:e2e@localhost:5432/e2e',
        BETTER_AUTH_SECRET: 'e2e-only-secret-at-least-32-characters',
        BETTER_AUTH_URL: `http://localhost:${AUTH_PORT}`,
        IRIS_EMAIL_API_URL: 'http://localhost:9',
        IRIS_EMAIL_API_KEY: 'e2e-only',
      },
    },
  ],
});
