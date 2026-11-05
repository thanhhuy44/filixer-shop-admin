import type { ReactNode } from "react";

import { cn } from "cn";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * §4.1 KPI stat card. One shape for the four numbers on the financial
 * dashboard and for the two operational counters on the fulfillment one.
 *
 * `tone="warning"` is the "pending fulfilment" alert card: the spec gives it a
 * warning border, a warning label and a destructive value, because it is the
 * only card on the screen that asks the operator to act.
 *
 * Every card reserves its height (`min-h-32`) including the skeleton, so the
 * page does not jump when the numbers land (spec: CLS < 0.05).
 */

export type KpiTone = "default" | "warning";

export interface KpiCardProps {
  readonly label: string;
  readonly value: ReactNode;
  readonly hint?: string;
  readonly tone?: KpiTone;
  readonly action?: ReactNode;
  readonly testId: string;
  readonly valueTestId?: string;
}

const CARD_HEIGHT = "min-h-32";

export const KpiCard = ({
  label,
  value,
  hint,
  tone = "default",
  action,
  testId,
  valueTestId,
}: KpiCardProps): ReactNode => (
  <Card
    data-testid={testId}
    data-tone={tone}
    className={cn(
      CARD_HEIGHT,
      "justify-between",
      tone === "warning" && "border border-warning/60 bg-warning-soft/20",
    )}
  >
    <CardHeader>
      <p
        className={cn(
          "text-xs font-medium",
          tone === "warning"
            ? "font-semibold text-warning"
            : "text-muted-foreground",
        )}
      >
        {label}
      </p>
    </CardHeader>
    <CardContent className="flex flex-col gap-1.5">
      <p
        data-testid={valueTestId}
        className={cn(
          "font-mono text-2xl font-bold",
          tone === "warning" ? "text-destructive" : "text-foreground",
        )}
      >
        {value}
      </p>
      {hint === undefined ? null : (
        <p className="text-2xs text-muted-foreground">{hint}</p>
      )}
      {action}
    </CardContent>
  </Card>
);

/**
 * Placeholder with the same height as the loaded card, so swapping one for the
 * other cannot shift the grid below it.
 */
export const KpiCardSkeleton = ({
  testId,
}: {
  readonly testId: string;
}): ReactNode => (
  <Card
    data-testid={testId}
    aria-hidden="true"
    className={cn(CARD_HEIGHT, "justify-between")}
  >
    <CardHeader>
      <Skeleton className="h-3 w-28" />
    </CardHeader>
    <CardContent className="flex flex-col gap-2">
      <Skeleton className="h-7 w-32" />
      <Skeleton className="h-2.5 w-40" />
    </CardContent>
  </Card>
);
