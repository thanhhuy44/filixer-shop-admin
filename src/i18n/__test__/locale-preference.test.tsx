import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";

import { describe, expect, it } from "vitest";

import { LocaleProvider, useLocale } from "@/i18n/context";
import { DEFAULT_LOCALE, LOCALE_COOKIE } from "@/i18n/locale";
import {
  localeCookieString,
  localeFromCookieValue,
  readCookieValue,
  writeLocalePreference,
} from "@/i18n/locale-preference";

/**
 * Locale persistence (TASK-15.7 / TASK-15.8).
 *
 * The cookie is the contract between the toggle and the server render: if the
 * parser and the writer disagree by one byte, the page silently falls back to
 * Vietnamese and the reload "reset" is back. Both halves are pinned here.
 */

const clearLocaleCookie = (): void => {
  document.cookie = `${LOCALE_COOKIE}=; path=/; max-age=0`;
};

describe("readCookieValue", () => {
  it("picks the named cookie out of a header string", () => {
    expect(readCookieValue("a=1; shop_locale=en; b=2", LOCALE_COOKIE)).toBe(
      "en",
    );
  });

  it("returns undefined when the cookie is absent", () => {
    expect(readCookieValue("a=1; b=2", LOCALE_COOKIE)).toBeUndefined();
    expect(readCookieValue("", LOCALE_COOKIE)).toBeUndefined();
    expect(readCookieValue(undefined, LOCALE_COOKIE)).toBeUndefined();
  });

  it("decodes the value and does not match a prefix of another name", () => {
    expect(
      readCookieValue("shop_locale_old=fr; shop_locale=en", LOCALE_COOKIE),
    ).toBe("en");
    expect(readCookieValue("shop_locale=vi%20x", LOCALE_COOKIE)).toBe("vi x");
  });
});

describe("localeFromCookieValue", () => {
  it("returns the stored locale", () => {
    expect(localeFromCookieValue("en")).toBe("en");
    expect(localeFromCookieValue("vi")).toBe("vi");
  });

  it("falls back to the default for a missing or unknown value", () => {
    expect(localeFromCookieValue(undefined)).toBe(DEFAULT_LOCALE);
    expect(localeFromCookieValue("")).toBe(DEFAULT_LOCALE);
    expect(localeFromCookieValue("fr")).toBe(DEFAULT_LOCALE);
  });
});

describe("locale preference round trip", () => {
  it("defaults to Vietnamese when the browser has no preference", () => {
    clearLocaleCookie();

    expect(readCookieValue(document.cookie, LOCALE_COOKIE)).toBeUndefined();
    expect(localeFromCookieValue(undefined)).toBe("vi");
  });

  it("writes a cookie the same reader picks back up", () => {
    clearLocaleCookie();

    // Not a session cookie, not http-only: it has to survive a reload and be
    // readable on both sides.
    const cookieString = localeCookieString("en");
    expect(cookieString).toContain("max-age=31536000");
    expect(cookieString).toContain("path=/");
    expect(cookieString).toContain("samesite=lax");
    expect(cookieString).not.toContain("httponly");

    writeLocalePreference("en");

    expect(document.cookie).toContain(`${LOCALE_COOKIE}=en`);
    // The browser parse path the client bundle runs at hydration.
    expect(readCookieValue(document.cookie, LOCALE_COOKIE)).toBe("en");
    expect(localeFromCookieValue("en")).toBe("en");

    clearLocaleCookie();
  });

  it("keeps the chosen locale on the first render, not after hydration", () => {
    const Probe = (): ReactNode => {
      const { locale } = useLocale();

      return <span data-testid="probe" data-locale={locale} />;
    };

    const english = renderToString(
      <LocaleProvider initialLocale="en">
        <Probe />
      </LocaleProvider>,
    );

    expect(english).toContain('data-locale="en"');

    const fallback = renderToString(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );

    expect(fallback).toContain('data-locale="vi"');
  });
});
