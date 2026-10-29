import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";

import { AdminShell } from "@/features/shell/components/admin-shell";
import { ForbiddenCard } from "@/features/shell/components/forbidden-card";
import { LocaleProvider, useLocale } from "@/i18n/context";
import { orpc } from "@/orpc/client";

/**
 * Protected layout for every `/admin/*` screen.
 *
 * The role now comes from the real `staff.me` procedure (TASK-1.2): the
 * procedure enforces the session server-side and returns `accessibleModules`,
 * so the shell no longer needs a fallback role. A missing/expired session lands
 * on the access card instead of rendering an admin shell with guessed rights.
 */
const ShellSkeleton = (): ReactNode => (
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

const AccessDenied = (): ReactNode => {
  const { t } = useLocale();

  return (
    <main className="p-6">
      <ForbiddenCard moduleLabel={t("shell.no_session")} t={t} />
    </main>
  );
};

const AuthedContent = (): ReactNode => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const staffMe = useQuery({ ...orpc.staff.me.queryOptions(), retry: false });

  if (staffMe.isPending) return <ShellSkeleton />;
  // `isError` and "no session" both leave `data` undefined, and the procedure
  // itself throws UNAUTHORIZED, so one guard covers both cases.
  if (!staffMe.data) return <AccessDenied />;

  return (
    <AdminShell role={staffMe.data.staff.role} pathname={pathname}>
      <Outlet />
    </AdminShell>
  );
};

const AuthedLayout = (): ReactNode => (
  <LocaleProvider>
    <AuthedContent />
  </LocaleProvider>
);

export const Route = createFileRoute("/_authed")({
  component: AuthedLayout,
});
