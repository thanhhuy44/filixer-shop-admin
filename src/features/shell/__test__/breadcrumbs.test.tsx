import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { breadcrumbsFor } from "../breadcrumbs";
import { Breadcrumbs } from "../components/breadcrumbs";

const t = (key: string): string => key;

describe("breadcrumbsFor", () => {
  it("returns nothing outside the admin area", () => {
    expect(breadcrumbsFor("/")).toEqual([]);
    expect(breadcrumbsFor("/login")).toEqual([]);
    expect(breadcrumbsFor("")).toEqual([]);
  });

  it("labels the admin root with the dashboard module", () => {
    expect(breadcrumbsFor("/admin")).toEqual([
      {
        kind: "module",
        id: "dashboard",
        path: "/admin",
        labelKey: "nav.dashboard",
      },
    ]);
  });

  it("resolves a known module to its i18n key", () => {
    const crumbs = breadcrumbsFor("/admin/orders");

    expect(crumbs).toHaveLength(2);
    expect(crumbs[1]).toEqual({
      kind: "module",
      id: "orders",
      path: "/admin/orders",
      labelKey: "nav.orders",
    });
  });

  it("replaces a uuid segment with a neutral label", () => {
    const crumbs = breadcrumbsFor(
      "/admin/collections/50000000-0000-4000-a000-000000000101",
    );

    expect(crumbs).toHaveLength(3);
    expect(crumbs[2]).toEqual({
      kind: "record",
      id: "/admin/collections/50000000-0000-4000-a000-000000000101",
      path: "/admin/collections/50000000-0000-4000-a000-000000000101",
      labelKey: "shell.crumb_detail",
    });
  });

  it("leaves a short id raw, because it is not a uuid", () => {
    const crumbs = breadcrumbsFor("/admin/products/42");

    expect(crumbs[2].kind).toBe("segment");
  });

  it("keeps unknown deeper segments as raw text instead of inventing keys", () => {
    const crumbs = breadcrumbsFor("/admin/products/42");

    expect(crumbs.map((crumb) => crumb.kind)).toEqual([
      "module",
      "module",
      "segment",
    ]);
    expect(crumbs[2]).toEqual({
      kind: "segment",
      id: "/admin/products/42",
      path: "/admin/products/42",
      segment: "42",
    });
  });

  it("builds cumulative paths for every crumb", () => {
    expect(
      breadcrumbsFor("/admin/products/42/variants").map((crumb) => crumb.path),
    ).toEqual([
      "/admin",
      "/admin/products",
      "/admin/products/42",
      "/admin/products/42/variants",
    ]);
  });

  it("normalises trailing and duplicated slashes", () => {
    expect(breadcrumbsFor("/admin/orders/")).toEqual(
      breadcrumbsFor("/admin/orders"),
    );
    expect(breadcrumbsFor("//admin//orders")).toEqual(
      breadcrumbsFor("/admin/orders"),
    );
  });

  it("treats an unknown module segment as raw text", () => {
    const crumbs = breadcrumbsFor("/admin/unknown");

    expect(crumbs[1].kind).toBe("segment");
  });
});

describe("Breadcrumbs", () => {
  it("renders nothing when the trail is empty", () => {
    const { container } = render(<Breadcrumbs crumbs={[]} t={t} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("renders the module trail with translated labels", () => {
    render(<Breadcrumbs crumbs={breadcrumbsFor("/admin/orders")} t={t} />);

    expect(screen.getByText("nav.dashboard")).toBeInTheDocument();
    expect(screen.getByText("nav.orders")).toBeInTheDocument();
  });

  it("links every crumb except the current page", () => {
    render(<Breadcrumbs crumbs={breadcrumbsFor("/admin/products/42")} t={t} />);

    // The registry's BreadcrumbPage also carries role="link" plus
    // aria-disabled, so assert on real anchors to prove it is not navigable.
    const anchors = screen
      .getAllByRole("link")
      .filter((element) => element.tagName === "A");

    expect(anchors.map((anchor) => anchor.getAttribute("href"))).toEqual([
      "/admin",
      "/admin/products",
    ]);
    expect(screen.getByText("42").tagName).toBe("SPAN");
  });

  it("marks the last crumb as the current page", () => {
    render(<Breadcrumbs crumbs={breadcrumbsFor("/admin/products/42")} t={t} />);

    expect(screen.getByText("42")).toHaveAttribute("aria-current", "page");
  });

  it("exposes the trail as a labelled landmark with an ordered list", () => {
    render(<Breadcrumbs crumbs={breadcrumbsFor("/admin/orders")} t={t} />);

    const nav = screen.getByRole("navigation", {
      name: "shell.breadcrumb_label",
    });

    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("list")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
