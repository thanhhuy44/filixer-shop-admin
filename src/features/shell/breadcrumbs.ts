/**
 * Breadcrumb trail — spec §3.2 (left side of the topbar).
 *
 * Pure derivation from the URL: known `/admin` modules resolve to an i18n key,
 * a UUID segment resolves to a neutral "Detail" label (a raw uuid in a
 * breadcrumb is noise, and the real title would need a data channel the header
 * does not have yet), and anything else (`new`, a tab) stays a raw segment so
 * the trail never invents a translation. No router import, so it is
 * unit-testable.
 */
import { findNavItem } from "./nav";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Breadcrumb =
  | {
      readonly kind: "module";
      readonly id: string;
      readonly path: string;
      readonly labelKey: string;
    }
  | {
      readonly kind: "record";
      readonly id: string;
      readonly path: string;
      readonly labelKey: string;
    }
  | {
      readonly kind: "segment";
      readonly id: string;
      readonly path: string;
      readonly segment: string;
    };

/** Normalises `/admin/orders//` to `["admin", "orders"]`. */
const segmentsOf = (path: string): string[] =>
  path.split("/").filter((segment) => segment.length > 0);

export const breadcrumbsFor = (path: string): readonly Breadcrumb[] => {
  const segments = segmentsOf(path);

  if (segments[0] !== "admin") return [];

  return segments.map((segment, index): Breadcrumb => {
    const crumbPath = `/${segments.slice(0, index + 1).join("/")}`;
    const module = findNavItem(crumbPath);

    if (module) {
      return {
        kind: "module",
        id: module.id,
        path: crumbPath,
        labelKey: module.labelKey,
      };
    }

    if (UUID_PATTERN.test(segment)) {
      return {
        kind: "record",
        id: crumbPath,
        path: crumbPath,
        labelKey: "shell.crumb_detail",
      };
    }

    return { kind: "segment", id: crumbPath, path: crumbPath, segment };
  });
};
