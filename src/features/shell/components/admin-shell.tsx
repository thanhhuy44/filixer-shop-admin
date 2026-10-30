import type { ReactNode } from "react";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useLocale } from "@/i18n/context";

import type { StaffRole } from "../nav";
import {
  canOpenPath,
  moduleForPath,
  visibleItemsFor,
  visibleSectionsFor,
} from "../nav";
import { ForbiddenCard } from "./forbidden-card";
import { Header } from "./header";
import { Sidebar } from "./sidebar";

/**
 * Admin shell layout — spec §3.1. Owns the chrome (sidebar + header) and
 * decides 403 vs content from the role matrix in `nav.ts`.
 *
 * `role` is a prop because it is server data (`staff.me`); the `_authed` route
 * passes it, which keeps this component free of data fetching.
 */

export interface AdminShellProps {
  readonly role: StaffRole;
  readonly pathname: string;
  readonly children: ReactNode;
}

export const AdminShell = ({
  role,
  pathname,
  children,
}: AdminShellProps): ReactNode => {
  const { t, locale, setLocale } = useLocale();

  const blockedModule = moduleForPath(pathname);
  const allowed = canOpenPath(role, pathname);

  return (
    <SidebarProvider>
      <Sidebar sections={visibleSectionsFor(role)} t={t} />
      <SidebarInset>
        <Header
          role={role}
          items={visibleItemsFor(role)}
          locale={locale}
          t={t}
          onLocaleChange={setLocale}
        />
        <main className="flex-1 p-4 md:p-6">
          {allowed ? (
            children
          ) : (
            <ForbiddenCard
              moduleLabel={blockedModule ? t(blockedModule.labelKey) : pathname}
              t={t}
            />
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
};
