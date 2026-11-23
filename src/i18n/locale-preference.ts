import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";

import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE } from "./locale";
import type { Locale } from "./locale";

/**
 * Locale persistence (TASK-15.8) — one cookie, read on both sides.
 *
 * `createIsomorphicFn` is what keeps the two reads honest: the server takes the
 * value from the request (`getCookie`), the browser from `document.cookie`, and
 * both go through the same parser so SSR and hydration cannot disagree about an
 * unknown or missing value.
 *
 * A year and `Lax`: the choice should survive reloads, full navigations and new
 * tabs, and it must be sent on top-level navigations so the server can render the
 * right language on the first byte.
 */
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** Picks one name out of a `Cookie` header or `document.cookie` string. */
export const readCookieValue = (
  cookieString: string | null | undefined,
  name: string,
): string | undefined => {
  if (!cookieString) return undefined;

  for (const part of cookieString.split(";")) {
    const trimmed = part.trim();
    const at = trimmed.indexOf("=");
    if (at < 0) continue;
    if (trimmed.slice(0, at) !== name) continue;

    return decodeURIComponent(trimmed.slice(at + 1));
  }

  return undefined;
};

/**
 * Unknown values are *not* an error: a stale cookie, a renamed locale or a
 * hand-edited one falls back to the default instead of breaking the page.
 */
export const localeFromCookieValue = (value: string | undefined): Locale =>
  isLocale(value) ? value : DEFAULT_LOCALE;

export const readLocalePreference = createIsomorphicFn()
  .server((): Locale => localeFromCookieValue(getCookie(LOCALE_COOKIE)))
  .client((): Locale =>
    localeFromCookieValue(readCookieValue(document.cookie, LOCALE_COOKIE)),
  );

/**
 * The `Set-Cookie`-style string, exported so the attributes can be asserted
 * without a browser: `document.cookie` only ever returns name=value pairs.
 */
export const localeCookieString = (locale: Locale): string =>
  `${LOCALE_COOKIE}=${encodeURIComponent(locale)}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; samesite=lax`;

/**
 * Client-only on purpose: the toggle is an event handler, so there is no server
 * render that could call this.
 */
export const writeLocalePreference = (locale: Locale): void => {
  document.cookie = localeCookieString(locale);
};
