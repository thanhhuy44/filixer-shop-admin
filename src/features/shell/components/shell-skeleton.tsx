import type { ReactNode } from "react";

/**
 * Loading surface for a `/admin/*` screen before its data or its guard answer
 * arrives. Extracted so the editor route can show the same shape the guard
 * shows, instead of a second, slightly different skeleton.
 */

export const ShellSkeleton = (): ReactNode => (
  <div
    data-testid="shell-skeleton"
    className="flex min-h-svh flex-col gap-3 p-6"
    aria-busy="true"
  >
    <div className="h-10 w-full animate-pulse rounded-md bg-surface-raised" />
    <div className="h-6 w-64 animate-pulse rounded-md bg-surface-raised" />
    <div className="h-6 w-48 animate-pulse rounded-md bg-surface-raised" />
  </div>
);
