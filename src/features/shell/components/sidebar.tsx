import type { ReactNode } from "react";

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

/**
 * Admin sidebar — spec §3.1. Components come from the shadcn registry
 * (`sidebar`), not hand-written markup: the registry version already owns the
 * mobile Sheet drawer, collapse-to-icon rail and `data-active` styling.
 *
 * Source: https://ui.shadcn.com/docs/components/base/sidebar (fetched 2026-10-29)
 *
 * Still props-only (sections + activePath + t) so it renders without a Router
 * context; the router `<Link>` swap happens when `/admin/*` routes land.
 */

export interface SidebarProps {
  readonly sections: readonly NavSection[];
  readonly activePath: string;
  readonly t: (key: string) => string;
}

export const Sidebar = ({
  sections,
  activePath,
  t,
}: SidebarProps): ReactNode => {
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
                    const isActive = item.path === activePath;

                    return (
                      <SidebarMenuItem key={item.id}>
                        <SidebarMenuButton
                          isActive={isActive}
                          tooltip={t(item.labelKey)}
                          className="h-11 ease-precision"
                          render={
                            <a
                              href={item.path}
                              aria-current={isActive ? "page" : undefined}
                            />
                          }
                        >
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
