import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * 403 surface for modules a role may not open (`staff.me.permissions`).
 * Deliberately not a redirect: the URL stays shareable and the message says why,
 * per spec §3.4 error states.
 */

export interface ForbiddenCardProps {
  readonly moduleLabel: string;
  readonly t: (key: string) => string;
  readonly onBack?: () => void;
}

export const ForbiddenCard = ({
  moduleLabel,
  t,
  onBack,
}: ForbiddenCardProps): ReactNode => {
  return (
    <Card
      role="alert"
      data-testid="forbidden-card"
      className="mx-auto max-w-md"
    >
      <CardHeader>
        <CardTitle>{t("shell.forbidden_title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-fg-secondary">
          {t("shell.forbidden_body")}{" "}
          <span className="font-medium">{moduleLabel}</span>
        </p>
        {onBack ? (
          <Button variant="secondary" onClick={onBack}>
            {t("shell.forbidden_back")}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
};
