import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/i18n/context";

/**
 * VI/EN pill for surfaces that have no shell chrome (sign-in). Same markup and
 * behaviour as the header control; kept local instead of extracted because the
 * shell version is part of the reviewed header redesign.
 */

const LOCALES = ["vi", "en"] as const;

export const LocaleToggle = (): ReactNode => {
  const { locale, setLocale, t } = useLocale();

  return (
    <div
      role="group"
      aria-label={t("shell.language")}
      className="flex items-center rounded-md border border-border p-0.5"
    >
      {LOCALES.map((value) => (
        <Button
          key={value}
          type="button"
          size="sm"
          variant={locale === value ? "secondary" : "ghost"}
          aria-pressed={locale === value}
          className="h-7 px-2 text-2xs uppercase"
          onClick={() => setLocale(value)}
        >
          {value}
        </Button>
      ))}
    </div>
  );
};
