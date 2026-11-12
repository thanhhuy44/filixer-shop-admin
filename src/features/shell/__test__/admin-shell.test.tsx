import type { ReactNode } from "react";

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { LocaleProvider } from "@/i18n/context";
import { translate } from "@/i18n/dictionaries";
import { DEFAULT_LOCALE } from "@/i18n/locale";

import { AdminShell } from "../components/admin-shell";
import type { StaffRole } from "../nav";
import { NAV_SECTIONS } from "../nav";

/**
 * Shell test harness: a router that owns exactly the module URLs the sidebar
 * links to, so `<Link to>` resolves the way it does in the app without pulling
 * the real route tree (which imports auth + the database client).
 */
const renderShell = async (
  pathname: string,
  role: StaffRole = "owner",
): Promise<void> => {
  const rootRoute = createRootRoute({
    component: (): ReactNode => (
      <LocaleProvider>
        <AdminShell role={role} pathname={pathname}>
          <p>module content</p>
        </AdminShell>
      </LocaleProvider>
    ),
  });

  const moduleRoutes = NAV_SECTIONS.flatMap((section) => section.items).map(
    (item) =>
      createRoute({
        getParentRoute: () => rootRoute,
        path: item.path,
        component: (): null => null,
      }),
  );

  const router = createRouter({
    routeTree: rootRoute.addChildren(moduleRoutes),
    history: createMemoryHistory({ initialEntries: [pathname] }),
    context: {},
  });

  await router.load();

  render(<RouterProvider router={router} />);
};

describe("admin shell", () => {
  it("renders every module as a router link for the owner", async () => {
    await renderShell("/admin");

    const sidebar = await screen.findByTestId("admin-sidebar");
    const links = within(sidebar).getAllByRole("link");

    expect(links).toHaveLength(10);
    expect(links.map((link) => link.getAttribute("href"))).toContain(
      "/admin/orders",
    );
  });

  it("marks the current module active and renders the breadcrumb trail", async () => {
    await renderShell("/admin/orders");

    const current = await screen.findAllByRole("link", { current: "page" });

    expect(
      current.some((link) => link.getAttribute("href") === "/admin/orders"),
    ).toBe(true);
    expect(
      screen.getByRole("navigation", {
        name: translate(DEFAULT_LOCALE, "shell.breadcrumb_label"),
      }),
    ).toBeInTheDocument();
  });

  it("hides modules the role may not see and shows the role badge", async () => {
    await renderShell("/admin/orders", "fulfillment");

    const sidebar = await screen.findByTestId("admin-sidebar");

    expect(within(sidebar).getAllByRole("link")).toHaveLength(4);
    expect(
      within(sidebar).queryByText(translate(DEFAULT_LOCALE, "nav.settings")),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(translate(DEFAULT_LOCALE, "shell.role.fulfillment")),
    ).toBeInTheDocument();
  });

  it("replaces the content with the 403 card when the role lacks the module", async () => {
    await renderShell("/admin/settings", "marketing");

    expect(await screen.findByTestId("forbidden-card")).toBeInTheDocument();
    expect(screen.queryByText("module content")).not.toBeInTheDocument();
  });

  /**
   * The palette's parts (`CommandInput`, `CommandList`, `CommandItem`) all read
   * cmdk's context. Without a `Command` root above them, cmdk throws
   * "Cannot read properties of undefined (reading 'subscribe')" the moment the
   * input mounts — which is what happened when the header search was clicked.
   * Typing here proves the context is present, not merely that a dialog opened.
   */
  it("opens the command palette and accepts typing", async () => {
    await renderShell("/admin");

    await userEvent.click(await screen.findByTestId("header-search-trigger"));

    const input = await screen.findByPlaceholderText(
      translate(DEFAULT_LOCALE, "shell.search_placeholder"),
    );

    await userEvent.type(input, "san");

    expect(input).toHaveValue("san");
  });
});
