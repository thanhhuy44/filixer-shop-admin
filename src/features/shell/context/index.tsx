import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import type { StaffRole } from "../nav";

/**
 * The signed-in staff member, for screens that need a capability rather than a
 * role.
 *
 * `_authed` already owns the `staff.me` query; without this context every page
 * that needs `permissions` would repeat the query. Pages must gate on a
 * permission string (`collections:write`), never on a role name — the BRD
 * matrix moves, permission strings are the contract the server enforces too.
 *
 * `isStub` marks the dev-only stub, so a screen can tell that the permissions
 * it sees were derived locally rather than returned by the server.
 */

export interface StaffContextValue {
  readonly role: StaffRole;
  readonly permissions: readonly string[];
  readonly isStub: boolean;
}

const StaffContext = createContext<StaffContextValue | null>(null);

export interface StaffProviderProps {
  readonly value: StaffContextValue;
  readonly children: ReactNode;
}

export const StaffProvider = ({
  value,
  children,
}: StaffProviderProps): ReactNode => (
  <StaffContext value={value}>{children}</StaffContext>
);

export const useStaff = (): StaffContextValue => {
  const value = useContext(StaffContext);

  if (!value) {
    throw new Error("useStaff must be used inside StaffProvider");
  }

  return value;
};

/**
 * Owner holds the `*` wildcard (see `ROLE_PERMISSIONS` in `src/orpc/rbac.ts`),
 * so a plain `includes(permission)` would answer "no" to every capability the
 * owner has — and the owner is the role the whole screen is reviewed with.
 * Both the wildcard and the explicit string count as a grant; anything else,
 * including a missing session, is "no".
 */
export const PERMISSION_WILDCARD = "*";

export const can = (
  staff: Pick<StaffContextValue, "permissions">,
  permission: string,
): boolean =>
  staff.permissions.includes(PERMISSION_WILDCARD) ||
  staff.permissions.includes(permission);
