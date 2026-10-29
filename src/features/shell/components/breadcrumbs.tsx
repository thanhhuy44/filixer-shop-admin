import type { ReactNode } from "react";

import type { Breadcrumb } from "../breadcrumbs";

/**
 * Breadcrumb trail — spec §3.2.
 *
 * Same contract as Sidebar: crumbs and `t` arrive as props, so it renders in a
 * unit test without a Router context. The last crumb is the current page and
 * is not a link.
 */

export interface BreadcrumbsProps {
  readonly crumbs: readonly Breadcrumb[];
  readonly t: (key: string) => string;
}

const labelOf = (crumb: Breadcrumb, t: (key: string) => string): string =>
  crumb.kind === "module" ? t(crumb.labelKey) : crumb.segment;

export const Breadcrumbs = ({
  crumbs,
  t,
}: BreadcrumbsProps): ReactNode | null => {
  if (crumbs.length === 0) return null;

  return (
    <nav aria-label={t("shell.breadcrumb_label")} data-testid="breadcrumbs">
      <ol className="flex flex-wrap items-center gap-1.5 text-xs">
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;

          return (
            <li key={crumb.id} className="flex items-center gap-1.5">
              {isLast ? (
                <span
                  aria-current="page"
                  className="font-medium text-foreground"
                >
                  {labelOf(crumb, t)}
                </span>
              ) : (
                <>
                  <a
                    href={crumb.path}
                    className="text-fg-secondary transition-colors duration-[120ms] hover:text-accent"
                  >
                    {labelOf(crumb, t)}
                  </a>
                  <span aria-hidden="true" className="text-muted-foreground">
                    /
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
