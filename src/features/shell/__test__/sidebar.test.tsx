import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Sidebar } from "../components/sidebar";
import { NAV_SECTIONS, visibleSectionsFor } from "../nav";

/** Stand-in for the i18n runtime: returns the key so assertions stay stable. */
const t = (key: string): string => key;

describe("Sidebar", () => {
  it("renders every module for the owner", () => {
    render(
      <Sidebar
        sections={visibleSectionsFor("owner")}
        activePath="/admin"
        t={t}
      />,
    );

    const sidebar = screen.getByTestId("admin-sidebar");

    expect(sidebar).toBeInTheDocument();
    expect(within(sidebar).getAllByRole("link")).toHaveLength(10);
  });

  it("renders only the modules a role may see", () => {
    render(
      <Sidebar
        sections={visibleSectionsFor("fulfillment")}
        activePath="/admin"
        t={t}
      />,
    );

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
    render(
      <Sidebar
        sections={visibleSectionsFor("marketing")}
        activePath="/admin"
        t={t}
      />,
    );

    expect(screen.getByText("nav.section.overview")).toBeInTheDocument();
    expect(screen.getByText("nav.dashboard")).toBeInTheDocument();
    expect(screen.getByText("nav.discounts")).toBeInTheDocument();
  });

  it("drops a section heading when the role sees none of its items", () => {
    render(
      <Sidebar
        sections={visibleSectionsFor("marketing")}
        activePath="/admin"
        t={t}
      />,
    );

    expect(screen.queryByText("nav.section.system")).not.toBeInTheDocument();
  });

  it("marks exactly the current route as the active page", () => {
    render(
      <Sidebar
        sections={visibleSectionsFor("owner")}
        activePath="/admin/orders"
        t={t}
      />,
    );

    const current = screen.getAllByRole("link", { current: "page" });

    expect(current).toHaveLength(1);
    expect(current[0]).toHaveAttribute("href", "/admin/orders");
  });

  it("exposes the navigation as a labelled landmark", () => {
    render(<Sidebar sections={NAV_SECTIONS} activePath="/admin" t={t} />);

    expect(
      screen.getByRole("navigation", { name: "shell.main_navigation" }),
    ).toBeInTheDocument();
  });
});
