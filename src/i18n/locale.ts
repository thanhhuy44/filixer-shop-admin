/**
 * Supported UI locales. The runtime dictionary loader lands with the i18n
 * wiring; the shell only needs the union today so the header pill is typed.
 */
export type Locale = "vi" | "en";

export const LOCALES: readonly Locale[] = ["vi", "en"];

export const DEFAULT_LOCALE: Locale = "vi";

/**
 * Locale preference cookie (TASK-15.7 / TASK-15.8).
 *
 * The header pill writes it and the server reads it for the first render, so the
 * document ships with the chosen language instead of flashing the default and
 * switching after hydration. It is not a credential — unlike the session cookie
 * it is deliberately readable by the client, which is what lets the toggle write
 * it without a round trip.
 */
export const LOCALE_COOKIE = "shop_locale";

export const isLocale = (value: unknown): value is Locale =>
  typeof value === "string" && LOCALES.includes(value as Locale);
