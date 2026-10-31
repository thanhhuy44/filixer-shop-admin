import { defineConfig, devices } from "@playwright/test";

/**
 * E2E harness — iteration 1 (smoke level).
 *
 * Port 4340 is deliberate: 3000 is taken by an unrelated host app and 4333 is
 * Frontend's dev server, so the harness owns its own port. `PORT` is passed to
 * `bun run dev` and wins over `.env.local` because dotenv does not override an
 * already-set variable.
 *
 * Chromium only for now: the suite is a visual/smoke gate for phase reviews,
 * not a cross-browser compatibility matrix.
 */
const PORT = 4340;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
    viewport: { width: 1440, height: 900 },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "bun run dev",
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      PORT: String(PORT),
      // Forwarded only for the opt-in real-data run, so the harness can point
      // at a throwaway Postgres instead of the unreachable host in `.env.local`.
      ...(process.env.DATABASE_URL
        ? {
            DATABASE_URL: process.env.DATABASE_URL,
            BETTER_AUTH_URL: `http://localhost:${PORT}`,
          }
        : {}),
      // Only forwarded when the caller asks for the stubbed run; the app still
      // requires `import.meta.env.DEV` before honouring it.
      ...(process.env.E2E_STAFF_STUB
        ? { VITE_STAFF_STUB: process.env.E2E_STAFF_STUB }
        : {}),
    },
  },
});
