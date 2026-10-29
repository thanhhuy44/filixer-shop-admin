/**
 * Supported UI locales. The runtime dictionary loader lands with the i18n
 * wiring; the shell only needs the union today so the header pill is typed.
 */
export type Locale = "vi" | "en";

export const LOCALES: readonly Locale[] = ["vi", "en"];

export const DEFAULT_LOCALE: Locale = "vi";
