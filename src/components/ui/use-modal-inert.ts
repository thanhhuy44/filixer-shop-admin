import { useEffect } from "react";

/**
 * TASK-15.13 — keep Tab inside a modal dialog.
 *
 * Base UI traps focus with visually hidden focus guards, but a guard only moves
 * focus back on the next animation frame: a fast Tab (key repeat, automation)
 * can step past it into the page behind the overlay. Two layers close that gap:
 *
 * 1. `inert` on every top-level node outside this dialog's portal, so the page
 *    behind is out of the tab order and cannot be activated.
 * 2. A capture-phase `Tab` handler that wraps focus at the first/last focusable
 *    element synchronously, before the browser can move it. Only the topmost
 *    dialog listens, so a nested confirm is not fought over by the picker below.
 *
 * Counting is per element, so stacked dialogs layer correctly: the underlying
 * portal becomes inert while the top one is open and is restored when only the
 * top one closes. Elements that were already `inert` are left alone on cleanup.
 */

interface InertRecord {
  count: number;
  owned: boolean;
}

const inertRecords = new WeakMap<Element, InertRecord>();

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

const tabbables = (root: HTMLElement): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => element.getClientRects().length > 0,
  );

/** Nested dialogs are portalled later, so the last one in DOM order is on top. */
const topmostDialog = (): Element | null => {
  const dialogs = document.querySelectorAll(
    '[role="dialog"], [role="alertdialog"]',
  );

  return dialogs[dialogs.length - 1] ?? null;
};

/** The direct body child that contains the popup (its portal node). */
const portalRoot = (popup: HTMLElement): HTMLElement => {
  let node: HTMLElement = popup;

  while (node.parentElement !== null && node.parentElement !== document.body) {
    node = node.parentElement;
  }

  return node;
};

export const useModalInert = (popup: HTMLElement | null): void => {
  useEffect(() => {
    if (popup === null) return;

    const ownPortal = portalRoot(popup);
    const marked: HTMLElement[] = [];

    for (const child of Array.from(document.body.children)) {
      if (child === ownPortal || child.tagName === "SCRIPT") continue;
      if (!(child instanceof HTMLElement)) continue;

      const record = inertRecords.get(child);

      if (record !== undefined) {
        record.count += 1;
      } else {
        const owned = !child.hasAttribute("inert");

        inertRecords.set(child, { count: 1, owned });
        if (owned) child.setAttribute("inert", "");
      }

      marked.push(child);
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Tab" || event.defaultPrevented) return;
      if (topmostDialog() !== popup) return;

      const items = tabbables(popup);

      if (items.length === 0) {
        event.preventDefault();
        popup.focus();

        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const inside = active !== null && popup.contains(active);

      if (!inside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();

        return;
      }

      if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.removeEventListener("keydown", onKeyDown, true);

      for (const element of marked) {
        const record = inertRecords.get(element);

        if (record === undefined) continue;

        record.count -= 1;

        if (record.count > 0) continue;

        inertRecords.delete(element);
        if (record.owned) element.removeAttribute("inert");
      }
    };
  }, [popup]);
};
