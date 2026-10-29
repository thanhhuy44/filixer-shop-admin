import type { ReactNode } from "react";

import {
  createFileRoute,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";

import { AdminShell } from "@/features/shell/components/admin-shell";
import type { StaffRole } from "@/features/shell/nav";
import { LocaleProvider } from "@/i18n/context";

/**
 * Protected layout for every `/admin/*` screen.
 *
 * Auth is not wired yet: TASK-1.2 adds `staff.me`, and this route will take
 * `role` from it in `beforeLoad`. Until then the role falls back to `owner` so
 * the shell renders — the 403 logic itself is real and comes from `nav.ts`.
 */
const FALLBACK_ROLE: StaffRole = "owner";

const AuthedLayout = (): ReactNode => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  return (
    <LocaleProvider>
      <AdminShell role={FALLBACK_ROLE} pathname={pathname}>
        <Outlet />
      </AdminShell>
    </LocaleProvider>
  );
};

export const Route = createFileRoute("/_authed")({
  component: AuthedLayout,
});
