import type { ReactNode } from "react";

import { useLocale } from "@/i18n/context";

import type { NavPath } from "../nav";
import { findNavItem } from "../nav";
import { iconForNavItem } from "./nav-icons";
import { PagePlaceholder } from "./page-placeholder";

/**
 * Stub body for a module route. Reads its label/title from the nav model so a
 * route file stays two lines and no copy is duplicated.
 */

export interface ModulePageProps {
  readonly path: NavPath;
}

export const ModulePage = ({ path }: ModulePageProps): ReactNode => {
  const { t } = useLocale();
  const item = findNavItem(path);

  if (!item) return null;

  return (
    <PagePlaceholder
      icon={iconForNavItem(item)}
      title={t(item.labelKey)}
      description={t(`shell.module_pending.${item.id}`)}
    />
  );
};
