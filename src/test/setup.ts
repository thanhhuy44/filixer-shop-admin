import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Deterministic test environment: assigned unconditionally, never read from a
// developer's `.env.local`, so a test run cannot depend on whatever env a
// machine happens to have. Note this also means the fail-fast contract in
// `src/env/server.ts` is not exercised here — proving it needs a child process
// launched with these variables stripped.
process.env.DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/test";
process.env.BETTER_AUTH_SECRET =
  "unit-test-better-auth-secret-key-min-32-characters";
process.env.BETTER_AUTH_URL = "http://localhost:3000";
process.env.STOREFRONT_API_KEY =
  "mock-storefront-api-key-min-32-characters-long";

// Automatically clean up after each test
afterEach(() => {
  cleanup();
});

/**
 * jsdom does not implement every browser API the component kit uses. The
 * polyfills below are guarded through an untyped view of `window`, otherwise
 * the static analysis on the jsdom Window type reports the runtime check as
 * "always truthy" and fails lint.
 */
const runtimeWindow = window as unknown as Record<string, unknown>;

// Polyfill window.matchMedia when the jsdom build does not provide it
if (!runtimeWindow.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

// Polyfill ResizeObserver (used by Base UI popovers and data tables)
if (!runtimeWindow.ResizeObserver) {
  Object.defineProperty(window, "ResizeObserver", {
    writable: true,
    configurable: true,
    value: class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
}

// cmdk scrolls its selected item into view on every selection change; jsdom
// has no layout engine and does not implement it, so the call throws before a
// single command-palette test can assert anything.
if (typeof Element.prototype.scrollIntoView !== "function") {
  Element.prototype.scrollIntoView = () => {};
}
