import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import type { Collection } from "../model";

/**
 * Collection list state shared by the page, the table and the delete dialog.
 *
 * `canWrite` is the only permission the list needs: the BRD gives Marketing
 * `collections:read` and Fulfillment nothing, so create/edit/delete controls
 * must not render for them. It comes from `staff.me.permissions`
 * (`collections:write`), never from a hardcoded role.
 *
 * `removeCollection` is injected rather than imported so the dialog and the
 * optimistic removal are testable without an oRPC client; the route passes the
 * real mutation once TASK-3.1 lands.
 */

export interface CollectionsContextValue {
  readonly collections: readonly Collection[];
  readonly canWrite: boolean;
  readonly removeCollection: (id: string) => void;
}

const CollectionsContext = createContext<CollectionsContextValue | null>(null);

export interface CollectionsProviderProps {
  readonly collections: readonly Collection[];
  readonly canWrite: boolean;
  readonly removeCollection: (id: string) => void;
  readonly children: ReactNode;
}

export const CollectionsProvider = ({
  collections,
  canWrite,
  removeCollection,
  children,
}: CollectionsProviderProps): ReactNode => (
  <CollectionsContext value={{ collections, canWrite, removeCollection }}>
    {children}
  </CollectionsContext>
);

export const useCollections = (): CollectionsContextValue => {
  const value = useContext(CollectionsContext);

  if (!value) {
    throw new Error("useCollections must be used inside CollectionsProvider");
  }

  return value;
};
