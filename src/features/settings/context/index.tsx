import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";

import type { StaffRole } from "@/features/shell/nav";

import type { InviteValues } from "../components/invite-dialog";
import type { StoreFormValues } from "../components/store-form";
import type {
  SortDirection,
  StaffMember,
  StaffSortKey,
  StoreSettings,
} from "../model";
import { nextDirection, STORE_DEFAULTS } from "../model";

/**
 * Settings feature state. The staff list is **local state** on purpose: the
 * `listStaff` / `inviteStaffMember` procedures are TASK-1.2 work, so there is
 * nothing to query yet. The provider takes `initialMembers` so tests can inject
 * fixtures and so the swap to TanStack Query is a one-file change.
 */

export interface SettingsContextValue {
  readonly members: readonly StaffMember[];
  readonly sortKey: StaffSortKey;
  readonly sortDirection: SortDirection;
  readonly sortBy: (key: StaffSortKey) => void;
  readonly invite: (values: InviteValues) => void;
  readonly changeRole: (email: string, role: StaffRole) => void;
  readonly remove: (member: StaffMember) => void;
  readonly store: StoreSettings;
  readonly saveStore: (values: StoreFormValues) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export interface SettingsProviderProps {
  readonly children: ReactNode;
  readonly initialMembers?: readonly StaffMember[];
}

const idFor = (email: string): string => `staff-${email.replace(/\W+/g, "-")}`;

export const SettingsProvider = ({
  children,
  initialMembers = [],
}: SettingsProviderProps): ReactNode => {
  const [members, setMembers] =
    useState<readonly StaffMember[]>(initialMembers);
  const [store, setStore] = useState<StoreSettings>(STORE_DEFAULTS);
  const [sortKey, setSortKey] = useState<StaffSortKey>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  const sortBy = (key: StaffSortKey): void => {
    setSortDirection(nextDirection(sortDirection, key === sortKey));
    setSortKey(key);
  };

  const invite = (values: InviteValues): void => {
    setMembers((current) => [
      ...current,
      {
        id: idFor(values.email),
        name: values.email.split("@")[0] ?? values.email,
        email: values.email,
        role: values.role,
        status: "invited",
        createdAt: new Date().toISOString().slice(0, 10),
      },
    ]);
  };

  const changeRole = (email: string, role: StaffRole): void => {
    setMembers((current) =>
      current.map((member) =>
        member.email === email ? { ...member, role } : member,
      ),
    );
  };

  const saveStore = (values: StoreFormValues): void => {
    setStore(values);
  };

  const remove = (member: StaffMember): void => {
    setMembers((current) =>
      current.filter((candidate) => candidate.id !== member.id),
    );
  };

  return (
    <SettingsContext
      value={{
        members,
        sortKey,
        sortDirection,
        sortBy,
        invite,
        changeRole,
        remove,
        store,
        saveStore,
      }}
    >
      {children}
    </SettingsContext>
  );
};

export const useSettings = (): SettingsContextValue => {
  const context = useContext(SettingsContext);

  if (!context) {
    throw new Error("useSettings must be used within a SettingsProvider.");
  }

  return context;
};
