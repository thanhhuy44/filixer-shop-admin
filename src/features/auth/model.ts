/**
 * Auth helpers shared by the `/sign-in` form and the `_authed` guard.
 *
 * Errors arrive from two different stacks (oRPC for procedures, better-auth
 * fetch for sign-in), so nothing here assumes one error class: both expose a
 * `code`/`status` pair, and that pair is all the UI branches on.
 */

const readField = (error: unknown, field: "code" | "status"): unknown => {
  if (typeof error !== "object" || error === null || !(field in error)) {
    return undefined;
  }

  return (error as Record<string, unknown>)[field];
};

/**
 * `true` only when the session is missing or expired — the state that must
 * lead to `/sign-in`. A network or server failure is NOT this: retrying after
 * a sign-in would loop, and the user would be told to log in for a DB outage.
 */
export const isAuthRequiredError = (error: unknown): boolean =>
  readField(error, "code") === "UNAUTHORIZED" ||
  readField(error, "status") === 401;

/**
 * i18n key for a failed sign-in. Deliberately coarse: better-auth's own
 * message text is not user-facing copy, and echoing it would leak which half
 * of the credentials was wrong.
 */
export const mapSignInErrorKey = (error: unknown): string => {
  const code = readField(error, "code");
  const status = readField(error, "status");

  if (code === "INVALID_EMAIL_OR_PASSWORD" || status === 401) {
    return "auth.error_invalid";
  }

  if (status === 500 || status === 502 || status === 503) {
    return "auth.error_unreachable";
  }

  return "auth.error_generic";
};
