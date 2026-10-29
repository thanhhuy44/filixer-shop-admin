import type { ReactNode } from "react";

import { createFileRoute, redirect } from "@tanstack/react-router";

import { client } from "@/orpc/client";

/**
 * Entry route. The app has no public marketing page, so `/` is a decision point
 * and nothing else: a valid session lands on the dashboard, anything else —
 * missing session, expired cookie, unreachable backend — lands on sign-in.
 *
 * Doing this in `beforeLoad` (not in a component) means SSR answers with a
 * redirect, so the browser never renders the transition or flashes the wrong
 * screen. A failed `staff.me` cannot be told apart from "no session" here, and
 * asking a visitor to sign in is the safe answer for both; the guards that
 * *can* tell them apart live on `/admin/*`.
 */

const SIGN_IN_PATH = "/sign-in";
const DASHBOARD_PATH = "/admin";

const HomeRedirect = (): ReactNode => (
  <div
    data-testid="home-redirect"
    aria-busy="true"
    className="flex min-h-svh items-center justify-center p-6"
  >
    <span className="font-mono text-2xs tracking-widest text-fg-secondary uppercase">
      Redirecting…
    </span>
  </div>
);

export const Route = createFileRoute("/")({
  beforeLoad: async (): Promise<void> => {
    try {
      await client.staff.me();
    } catch {
      throw redirect({ to: SIGN_IN_PATH });
    }

    throw redirect({ to: DASHBOARD_PATH });
  },
  component: HomeRedirect,
});
