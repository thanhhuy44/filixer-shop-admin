import type { ReactNode } from "react";

import { createFileRoute } from "@tanstack/react-router";

import { SignInPage } from "@/features/auth";
import { LocaleProvider } from "@/i18n/context";
import { readLocalePreference } from "@/i18n/locale-preference";

/**
 * Public sign-in route. Owns only the locale provider: the form, validation and
 * error copy live in `src/features/auth`, and the guard that sends people here
 * lives in `_authed.tsx`.
 */

const SignInRoute = (): ReactNode => (
  <LocaleProvider initialLocale={readLocalePreference()}>
    <SignInPage />
  </LocaleProvider>
);

export const Route = createFileRoute("/sign-in")({
  component: SignInRoute,
});
