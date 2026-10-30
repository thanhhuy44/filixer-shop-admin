import { Fragment } from "react";
import type { ReactNode } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

import type { Breadcrumb as BreadcrumbData } from "../breadcrumbs";

/**
 * Breadcrumb trail — spec §3.2. Built from the shadcn registry component so the
 * separator, `role="link"` current page and `aria-current` semantics stay the
 * registry's job.
 *
 * Source: https://ui.shadcn.com/docs/components/base/breadcrumb (fetched 2026-10-29)
 */

export interface BreadcrumbsProps {
  readonly crumbs: readonly BreadcrumbData[];
  readonly t: (key: string) => string;
}

const labelOf = (crumb: BreadcrumbData, t: (key: string) => string): string =>
  crumb.kind === "segment" ? crumb.segment : t(crumb.labelKey);

export const Breadcrumbs = ({
  crumbs,
  t,
}: BreadcrumbsProps): ReactNode | null => {
  if (crumbs.length === 0) return null;

  return (
    <Breadcrumb aria-label={t("shell.breadcrumb_label")}>
      <BreadcrumbList className="text-xs">
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;

          return (
            <Fragment key={crumb.id}>
              <BreadcrumbItem>
                {isLast ? (
                  <BreadcrumbPage>{labelOf(crumb, t)}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink href={crumb.path} className="ease-precision">
                    {labelOf(crumb, t)}
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {isLast ? null : <BreadcrumbSeparator />}
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
};
