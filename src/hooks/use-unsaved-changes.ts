import { useEffect } from "react";

import { useBlocker } from "@tanstack/react-router";

/**
 * Dirty-state exit guard — TASK-2.4.
 *
 * Two paths, deliberately separate:
 * - in-app navigation is blocked by `useBlocker` (with resolver, so the editor
 *   can show its own confirm dialog);
 * - tab close / reload uses a plain `beforeunload` listener. The router's
 *   `enableBeforeUnload` option exists in the typings of this version, but
 *   neither `@tanstack/react-router` nor `@tanstack/router-core` contained a
 *   `beforeunload` handler when checked (2026-10-29), so the listener is owned
 *   here rather than assumed to work.
 *
 * Source: https://tanstack.com/router/latest/docs/guide/navigation-blocking
 * (fetched 2026-10-29)
 */
export type BlockerStatus = "blocked" | "idle";

export interface UnsavedChangesBlocker {
  readonly status: BlockerStatus;
  readonly proceed: () => void;
  readonly reset: () => void;
}

export const useUnsavedChanges = (isDirty: boolean): UnsavedChangesBlocker => {
  const blocker = useBlocker({
    shouldBlockFn: () => isDirty,
    disabled: !isDirty,
    withResolver: true,
  });

  // Browser-API subscription, not state synchronisation: the listener must
  // follow the dirty flag for as long as the editor is mounted.
  useEffect(() => {
    if (!isDirty) return;

    const warn = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", warn);

    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  return {
    status: blocker.status,
    proceed: () => blocker.proceed?.(),
    reset: () => blocker.reset?.(),
  };
};
