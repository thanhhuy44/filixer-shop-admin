import type { StaffRole } from "./nav";

/**
 * Dev-only `staff.me` stub (design review + e2e screenshots).
 *
 * Real authentication needs `shop_admin` and a session, which the review
 * environment does not have, so every `/admin/*` route used to collapse into
 * the same card and the screenshots were useless. With the stub on, the guard
 * renders the shell for `owner` instead of waiting on the procedure.
 *
 * TWO gates, both required:
 * 1. `import.meta.env.DEV` — Vite replaces this with `false` in a production
 *    build, so the branch below is dead code there and the flag is never read.
 * 2. `VITE_STAFF_STUB === "owner"` — opt-in per dev shell; unset means normal
 *    behaviour, so the three guard states stay reachable without the stub.
 *
 * Only `owner` is accepted on purpose: the stub exists to show every module,
 * and any other role would silently hide some of them.
 */

const STUB_FLAG_VALUE = "owner";
const STUB_ROLE: StaffRole = "owner";

export const readStaffStubRole = (): StaffRole | null => {
  if (!import.meta.env.DEV) return null;

  const flag = import.meta.env.VITE_STAFF_STUB;

  return flag === STUB_FLAG_VALUE ? STUB_ROLE : null;
};
