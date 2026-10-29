import type { Locale } from "./locale";
import enJson from "./locales/en.json";
import viJson from "./locales/vi.json";

/**
 * Dot-notation dictionaries. The locale files are nested JSON; the shell reads
 * flat keys (`shell.breadcrumb_label`), so they are flattened once at module
 * load. Keys missing in one locale are caught by `locales.test.ts`.
 */
export type Dictionary = Readonly<Record<string, string>>;

const flatten = (
  source: Record<string, unknown>,
  prefix = "",
  target: Record<string, string> = {},
): Dictionary => {
  for (const [key, value] of Object.entries(source)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (typeof value === "string") {
      target[path] = value;
    } else if (value !== null && typeof value === "object") {
      flatten(value as Record<string, unknown>, path, target);
    }
  }

  return target;
};

export const dictionaries: Readonly<Record<Locale, Dictionary>> = {
  en: flatten(enJson),
  vi: flatten(viJson),
};

/** Missing keys return the key itself so the gap is visible in the UI. */
export const translate = (locale: Locale, key: string): string =>
  dictionaries[locale][key] ?? key;
