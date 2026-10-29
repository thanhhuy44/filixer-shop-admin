import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

import { Sidebar } from "../components/sidebar";
import { NAV_SECTIONS, visibleSectionsFor } from "../nav";

/** Stand-in for the i18n runtime: returns the key so assertions stay stable. */
const t = (key: string): string => key;

/**
 * The registry Sidebar reads its open state from `SidebarProvider`, and its
 * menu buttons render a tooltip when collapsed, which needs `TooltipProvider`.
 * Both are the app-level wrappers the real layout will use.
 */
const renderSidebar = (
  sections: typeof NAV_SECTIONS,
  activePath: string,
): void => {
  render(
    <TooltipProvider>
      <SidebarProvider>
        <Sidebar sections={sections} activePath={activePath} t={t} />
      </SidebarProvider>
    </TooltipProvider>,
  );
};

describe("Sidebar", () => {
  it("renders every module for the owner", () => {
    renderSidebar(visibleSectionsFor("owner"), "/admin");

    const sidebar = screen.getByTestId("admin-sidebar");

    expect(sidebar).toBeInTheDocument();
    expect(within(sidebar).getAllByRole("link")).toHaveLength(10);
  });

  it("renders only the modules a role may see", () => {
    renderSidebar(visibleSectionsFor("fulfillment"), "/admin");

    const links = screen.getAllByRole("link");

    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/admin",
      "/admin/orders",
      "/admin/products",
      "/admin/inventory",
    ]);
    expect(screen.queryByText("nav.settings")).not.toBeInTheDocument();
    expect(screen.queryByText("nav.discounts")).not.toBeInTheDocument();
  });

  it("translates section headings and items through the injected t()", () => {
    renderSidebar(visibleSectionsFor("marketing"), "/admin");

    expect(screen.getByText("nav.section.overview")).toBeInTheDocument();
    expect(screen.getByText("nav.dashboard")).toBeInTheDocument();
    expect(screen.getByText("nav.discounts")).toBeInTheDocument();
  });

  it("drops a section heading when the role sees none of its items", () => {
    renderSidebar(visibleSectionsFor("marketing"), "/admin");

    expect(screen.queryByText("nav.section.system")).not.toBeInTheDocument();
  });

  it("marks exactly the current route as the active page", () => {
    renderSidebar(visibleSectionsFor("owner"), "/admin/orders");

    const current = screen.getAllByRole("link", { current: "page" });

    expect(current).toHaveLength(1);
    expect(current[0]).toHaveAttribute("href", "/admin/orders");
  });

  it("exposes the navigation as a labelled landmark", () => {
    renderSidebar(NAV_SECTIONS, "/admin");

    expect(
      screen.getByRole("navigation", { name: "shell.main_navigation" }),
    ).toBeInTheDocument();
  });
});
