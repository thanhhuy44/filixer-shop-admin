import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Translate } from "@/i18n/context";

/**
 * Backend failure state for the `/admin/*` guard.
 *
 * Kept separate from `ForbiddenCard` on purpose: "your role may not open this"
 * is a decision, "we could not reach the server" is an outage. Telling a user
 * to log in, or that they lack permission, when the database is down gives them
 * the wrong action — so this card offers the only useful one: retry.
 */

export interface BackendErrorCardProps {
  readonly t: Translate;
  readonly onRetry: () => void;
  readonly isRetrying: boolean;
}

export const BackendErrorCard = ({
  t,
  onRetry,
  isRetrying,
}: BackendErrorCardProps): ReactNode => (
  <Card role="alert" data-testid="backend-error" className="mx-auto max-w-md">
    <CardHeader>
      <CardTitle>{t("error.backend_title")}</CardTitle>
    </CardHeader>
    <CardContent className="flex flex-col gap-4">
      <p className="text-sm text-fg-secondary">{t("error.backend_body")}</p>
      <Button
        variant="secondary"
        onClick={onRetry}
        disabled={isRetrying}
        data-testid="backend-error-retry"
      >
        {isRetrying ? t("error.retrying") : t("error.retry")}
      </Button>
    </CardContent>
  </Card>
);
