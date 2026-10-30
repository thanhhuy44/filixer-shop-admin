import type { ReactNode } from "react";

import { Link, useRouterState } from "@tanstack/react-router";

import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  Sidebar as SidebarRoot,
} from "@/components/ui/sidebar";

import type { NavSection } from "../nav";
import { isActivePath } from "../nav";
import { iconForNavItem } from "./nav-icons";

/**
 * Admin sidebar — spec §3.1. Components come from the shadcn registry
 * (`sidebar`), navigation uses the router `<Link>` so client-side routing and
 * `data-status="active"` come from TanStack rather than a hand-rolled anchor.
 *
 * Source: https://ui.shadcn.com/docs/components/base/sidebar (fetched 2026-10-29)
 * Source: https://tanstack.com/router/latest/docs/guide/navigation (fetched 2026-10-29)
 */

export interface SidebarProps {
  readonly sections: readonly NavSection[];
  readonly t: (key: string) => string;
}

export const Sidebar = ({ sections, t }: SidebarProps): ReactNode => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  return (
    <SidebarRoot collapsible="icon" data-testid="admin-sidebar">
      <SidebarContent>
        <nav aria-label={t("shell.main_navigation")}>
          {sections.map((section) => (
            <SidebarGroup key={section.id}>
              <SidebarGroupLabel className="font-medium tracking-[0.02em]">
                {t(section.labelKey)}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {section.items.map((item) => {
                    const isActive = isActivePath(item.path, pathname);
                    const Icon = iconForNavItem(item);

                    return (
                      <SidebarMenuItem key={item.id}>
                        <SidebarMenuButton
                          isActive={isActive}
                          tooltip={t(item.labelKey)}
                          className="h-11 ease-precision"
                          render={
                            <Link
                              to={item.path}
                              aria-current={isActive ? "page" : undefined}
                              data-testid={`nav-item-${item.id}`}
                            />
                          }
                        >
                          <Icon aria-hidden="true" />
                          <span>{t(item.labelKey)}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
    </SidebarRoot>
  );
};
