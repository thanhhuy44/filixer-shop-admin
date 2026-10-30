import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Navigate,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";

import { AdminShell } from "@/features/shell/components/admin-shell";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { resolveGuardState } from "@/features/shell/guard-state";
import type { StaffRole } from "@/features/shell/nav";
import { StaffProvider } from "@/features/shell/staff-context";
import { readStaffStubRole } from "@/features/shell/staff-stub";
import { LocaleProvider, useLocale } from "@/i18n/context";
import { orpc } from "@/orpc/client";
import { getRolePermissions } from "@/orpc/rbac";

/**
 * Protected layout for every `/admin/*` screen.
 *
 * Three outcomes, kept apart because they need different copy and a different
 * action from the user (spec §3.4 error states):
 *
 * - **no session** (`UNAUTHORIZED`) → `/sign-in`. Telling someone "your role
 *   does not include this page" when they are simply logged out was the bug.
 * - **role lacks the module** → `ForbiddenCard`, rendered by `AdminShell` from
 *   the RBAC matrix. That is the only real 403.
 * - **backend failure** (anything else) → error card with a working retry;
 *   retrying is the only useful action for an outage.
 *
 * The decision itself lives in `resolveGuardState` (pure, unit-tested); this
 * route only maps query state to components.
 *
 * `retry: false`: a 401/403 does not become a 200 on the third attempt, so the
 * default three retries only delay the correct screen (and every e2e route).
 */

const SIGN_IN_PATH = "/sign-in";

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

const AuthedContent = (): ReactNode => {
  const { t } = useLocale();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  const stubRole = readStaffStubRole();
  const staffMe = useQuery({
    ...orpc.staff.me.queryOptions(),
    retry: false,
    // With the dev stub on, the shell renders without asking the backend —
    // that is the whole point of the stub (design review without a database).
    enabled: stubRole === null,
  });

  /**
   * One shell for both paths, so a page never has to guess where its role and
   * permissions came from. The stub derives permissions from the RBAC matrix
   * locally; a real session uses what `staff.me` returned.
   */
  const shell = (
    role: StaffRole,
    permissions: readonly string[],
    isStub: boolean,
  ): ReactNode => (
    <AdminShell role={role} pathname={pathname}>
      <StaffProvider value={{ role, permissions, isStub }}>
        <Outlet />
      </StaffProvider>
    </AdminShell>
  );

  if (stubRole !== null) {
    return shell(stubRole, getRolePermissions(stubRole), true);
  }

  const guard = resolveGuardState({
    isPending: staffMe.isPending,
    isError: staffMe.isError,
    error: staffMe.error,
    hasData: staffMe.data !== undefined,
  });

  if (guard === "pending") return <ShellSkeleton />;
  if (guard === "auth-required") return <Navigate to={SIGN_IN_PATH} replace />;

  if (guard === "backend-error") {
    return (
      <main className="p-6">
        <BackendErrorCard
          t={t}
          isRetrying={staffMe.isFetching}
          onRetry={() => {
            void staffMe.refetch();
          }}
        />
      </main>
    );
  }

  const role = staffMe.data?.staff.role;

  if (!role) return <Navigate to={SIGN_IN_PATH} replace />;

  return shell(role, staffMe.data?.permissions ?? [], false);
};

const AuthedLayout = (): ReactNode => (
  <LocaleProvider>
    <AuthedContent />
  </LocaleProvider>
);

export const Route = createFileRoute("/_authed")({
  component: AuthedLayout,
});
