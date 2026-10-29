import type { ReactNode } from "react";

import type { NavSection } from "../nav";

/**
 * Presentational sidebar — spec §3.1.
 *
 * No router, no i18n runtime, no Base UI imports: `items` and `t` arrive as
 * props so the component renders in a unit test without a Router context and
 * does not block on the pending dependency install. Swap the anchor for the
 * router <Link> once the shell route exists (keyboard/active handling is
 * already correct: `aria-current` drives the active style).
 */

export interface SidebarProps {
  readonly sections: readonly NavSection[];
  readonly activePath: string;
  readonly t: (key: string) => string;
}

const ITEM_CLASS =
  "flex min-h-11 items-center rounded-md px-3 text-sm transition-colors duration-[120ms]";
const ITEM_IDLE_CLASS = "text-fg-secondary hover:bg-accent-soft";
const ITEM_ACTIVE_CLASS = "bg-accent-soft text-accent font-medium";

export const Sidebar = ({
  sections,
  activePath,
  t,
}: SidebarProps): ReactNode => {
  return (
    <nav
      aria-label={t("shell.main_navigation")}
      className="hidden w-60 shrink-0 border-r border-border bg-surface lg:block"
      data-testid="admin-sidebar"
    >
      <ul className="flex flex-col gap-6 p-3">
        {sections.map((section) => (
          <li key={section.id}>
            <p className="px-3 pb-1 text-2xs uppercase tracking-wide text-muted-foreground">
              {t(section.labelKey)}
            </p>
            <ul className="flex flex-col gap-0.5">
              {section.items.map((item) => {
                const isActive = item.path === activePath;

                return (
                  <li key={item.id}>
                    <a
                      href={item.path}
                      aria-current={isActive ? "page" : undefined}
                      className={`${ITEM_CLASS} ${
                        isActive ? ITEM_ACTIVE_CLASS : ITEM_IDLE_CLASS
                      }`}
                    >
                      {t(item.labelKey)}
                    </a>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </nav>
  );
};
