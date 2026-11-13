import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";

import { translate } from "./dictionaries";
import { DEFAULT_LOCALE } from "./locale";
import type { Locale } from "./locale";
import { writeLocalePreference } from "./locale-preference";

/**
 * Locale state + `t()` for the admin shell. One provider at the `_authed`
 * layout; every child (header, pages) reads the same dictionary, so switching
 * the VI/EN pill re-renders the whole shell.
 */

export type Translate = (key: string) => string;

export interface LocaleContextValue {
  readonly locale: Locale;
  readonly t: Translate;
  readonly setLocale: (locale: Locale) => void;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export interface LocaleProviderProps {
  readonly children: ReactNode;
  readonly initialLocale?: Locale;
}

export const LocaleProvider = ({
  children,
  initialLocale = DEFAULT_LOCALE,
}: LocaleProviderProps): ReactNode => {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = (next: Locale): void => {
    setLocaleState(next);
    // Persist first: a reload must come back in the chosen language, and the
    // document attribute keeps assistive tech in sync without a navigation.
    writeLocalePreference(next);
    document.documentElement.lang = next;
  };

  return (
    <LocaleContext
      value={{
        locale,
        t: (key: string): string => translate(locale, key),
        setLocale,
      }}
    >
      {children}
    </LocaleContext>
  );
};

export const useLocale = (): LocaleContextValue => {
  const context = useContext(LocaleContext);

  if (!context) {
    throw new Error("useLocale must be used within a LocaleProvider.");
  }

  return context;
};
