import type { StaffRole } from "@/features/shell/nav";

/**
 * Staff management domain types + pure helpers. Kept free of React and of the
 * oRPC client so the table/dialog components and their tests stay trivial.
 * `staff.me` / `listStaff` will map their rows into `StaffMember` once TASK-1.2
 * lands; nothing here invents data.
 */

export type StaffStatus = "active" | "invited" | "suspended";

export interface StaffMember {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: StaffRole;
  readonly status: StaffStatus;
  /** ISO date; rendered as-is so tests do not depend on a locale table. */
  readonly createdAt: string;
}

export type StaffSortKey = "name" | "role" | "status" | "createdAt";
export type SortDirection = "asc" | "desc";

export const ROLE_LABEL_KEY: Record<StaffRole, string> = {
  owner: "shell.role.owner",
  manager: "shell.role.manager",
  fulfillment: "shell.role.fulfillment",
  marketing: "shell.role.marketing",
};

/** Spec §3.2: Active emerald, Invited amber, Suspended muted. */
export const STATUS_TONE: Record<StaffStatus, string> = {
  active: "bg-success-soft text-success",
  invited: "bg-warning-soft text-warning",
  suspended: "bg-surface-raised text-fg-secondary",
};

/** Inline capability copy shown next to each role in the invite dialog. */
export const ROLE_CAPABILITY_KEY: Record<StaffRole, string> = {
  owner: "settings.role_capability.owner",
  manager: "settings.role_capability.manager",
  fulfillment: "settings.role_capability.fulfillment",
  marketing: "settings.role_capability.marketing",
};

/**
 * Store settings form values — mirrors the `stores` table from TASK-1.1
 * (`src/db/schema.ts`) field for field, so nothing here is invented.
 */
export interface StoreSettings {
  readonly name: string;
  readonly contactEmail: string;
  readonly currency: "VND" | "USD";
  readonly locale: "vi-VN" | "en-US";
  readonly timezone: "Asia/Ho_Chi_Minh" | "Asia/Bangkok" | "UTC";
  readonly weightUnit: "kg" | "g";
  readonly dimensionUnit: "cm" | "mm";
}

export const STORE_DEFAULTS: StoreSettings = {
  name: "",
  contactEmail: "",
  currency: "VND",
  locale: "vi-VN",
  timezone: "Asia/Ho_Chi_Minh",
  weightUnit: "kg",
  dimensionUnit: "cm",
};

export const CURRENCY_OPTIONS = ["VND", "USD"] as const;
export const LOCALE_OPTIONS = ["vi-VN", "en-US"] as const;
export const TIMEZONE_OPTIONS = [
  "Asia/Ho_Chi_Minh",
  "Asia/Bangkok",
  "UTC",
] as const;
export const WEIGHT_UNIT_OPTIONS = ["kg", "g"] as const;
export const DIMENSION_UNIT_OPTIONS = ["cm", "mm"] as const;

export const ASSIGNABLE_ROLES: readonly StaffRole[] = [
  "manager",
  "fulfillment",
  "marketing",
];

const compare = (left: string, right: string): number =>
  left.localeCompare(right, "vi");

export const sortStaff = (
  members: readonly StaffMember[],
  key: StaffSortKey,
  direction: SortDirection,
): readonly StaffMember[] => {
  const sorted = [...members].sort((a, b) => compare(a[key], b[key]));

  return direction === "asc" ? sorted : sorted.reverse();
};

export const nextDirection = (
  current: SortDirection,
  isSameKey: boolean,
): SortDirection => (isSameKey && current === "asc" ? "desc" : "asc");
