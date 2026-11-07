import type { ReactNode } from "react";

import { LocaleToggle } from "@/components/locale-toggle";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useLocale } from "@/i18n/context";

import { SignInForm } from "./components/sign-in-form";

/**
 * Sign-in surface — the "no session" state of the app.
 *
 * Carries `data-testid="auth-required"` because that is the state it stands
 * for: the guard sends every unauthenticated request here, so the sign-in
 * screen and the "authentication required" state are the same thing to a
 * tester. The card explains why the user is here instead of on the page they
 * asked for, then asks for credentials and nothing else.
 */

export const SignInPage = (): ReactNode => {
  const { t } = useLocale();

  return (
    <main
      data-testid="auth-required"
      className="flex min-h-svh flex-col items-center justify-center gap-6 p-6"
    >
      <div className="flex w-full max-w-sm flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="font-mono text-2xs tracking-widest text-fg-secondary uppercase">
            {t("auth.brand")}
          </span>
          <LocaleToggle />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t("auth.required_title")}</CardTitle>
            <CardDescription>{t("auth.required_body")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <SignInForm t={t} />
            <p className="text-xs text-fg-secondary">{t("auth.invite_only")}</p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
};
