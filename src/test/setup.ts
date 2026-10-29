import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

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
