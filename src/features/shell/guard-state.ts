import { isAuthRequiredError } from "@/features/auth/model";

/**
 * Which screen the `/admin/*` guard must render.
 *
 * Pure and exported so the three states are unit-testable without mounting the
 * route (the route file only wires query → state → component), and so the
 * distinction is reviewable in one place:
 *
 * - `pending`        → skeleton
 * - `auth-required`  → `/sign-in` (no session; not a permissions problem)
 * - `backend-error`  → error card with retry (outage; not a permissions problem)
 * - `ready`          → admin shell, and only here can a real 403 appear
 */

export type GuardState =
  "pending" | "auth-required" | "backend-error" | "ready";

export interface GuardQueryState {
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  readonly hasData: boolean;
}

export const resolveGuardState = (query: GuardQueryState): GuardState => {
  if (query.isPending) return "pending";

  if (query.isError) {
    return isAuthRequiredError(query.error) ? "auth-required" : "backend-error";
  }

  if (!query.hasData) return "auth-required";

  return "ready";
};
