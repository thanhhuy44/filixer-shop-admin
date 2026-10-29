import { describe, expect, it } from "vitest";

import {
  canOpenPath,
  canSeeItem,
  findNavItem,
  isActivePath,
  moduleForPath,
  NAV_SECTIONS,
  navModuleCount,
  STAFF_ROLES,
  visibleItemsFor,
  visibleSectionsFor,
} from "../nav";
import type { StaffRole } from "../nav";

const idsFor = (role: StaffRole): string[] =>
  visibleItemsFor(role).map((item) => item.id);

describe("sidebar navigation model", () => {
  it("exposes every module exactly once with a unique path and i18n key", () => {
    const items = NAV_SECTIONS.flatMap((section) => section.items);

    expect(items).toHaveLength(10);
    expect(items).toHaveLength(navModuleCount());
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    expect(new Set(items.map((item) => item.path)).size).toBe(items.length);
    expect(new Set(items.map((item) => item.labelKey)).size).toBe(items.length);

    for (const item of items) {
      expect(item.path.startsWith("/admin")).toBe(true);
      expect(item.labelKey.startsWith("nav.")).toBe(true);
      expect(item.roles.length).toBeGreaterThan(0);
    }
  });

  it("uses exactly BA's module ids from the staff.me contract", () => {
    const contractModules = [
      "dashboard",
      "orders",
      "products",
      "collections",
      "inventory",
      "customers",
      "discounts",
      "campaigns",
      "settings",
      "audit_logs",
    ];

    const moduleIds = NAV_SECTIONS.flatMap((section) =>
      section.items.map((item) => item.id),
    );

    expect(moduleIds).toEqual(contractModules);
  });

  it("only assigns roles that exist in the staff role enum", () => {
    for (const section of NAV_SECTIONS) {
      expect(section.labelKey.startsWith("nav.section.")).toBe(true);

      for (const item of section.items) {
        for (const role of item.roles) {
          expect(STAFF_ROLES).toContain(role);
        }
      }
    }
  });

  it("gives the owner and the manager every module", () => {
    expect(idsFor("owner")).toHaveLength(navModuleCount());
    expect(idsFor("manager")).toHaveLength(navModuleCount());
  });

  it("always shows the dashboard to every role", () => {
    for (const role of STAFF_ROLES) {
      expect(idsFor(role)).toContain("dashboard");
    }
  });

  it("shows marketing the growth set and hides operations", () => {
    const marketing = idsFor("marketing");

    expect(marketing).toEqual([
      "dashboard",
      "products",
      "collections",
      "customers",
      "discounts",
      "campaigns",
    ]);
    expect(marketing).not.toContain("orders");
    expect(marketing).not.toContain("inventory");
    expect(marketing).not.toContain("settings");
    expect(marketing).not.toContain("audit_logs");
  });

  it("gives fulfillment orders, stock and read-only catalog only", () => {
    const fulfillment = idsFor("fulfillment");

    expect(fulfillment).toEqual([
      "dashboard",
      "orders",
      "products",
      "inventory",
    ]);
    expect(fulfillment).not.toContain("collections");
    expect(fulfillment).not.toContain("customers");
    expect(fulfillment).not.toContain("discounts");
    expect(fulfillment).not.toContain("campaigns");
    expect(fulfillment).not.toContain("settings");
    expect(fulfillment).not.toContain("audit_logs");
  });

  it("limits settings and audit logs to owner and manager", () => {
    for (const role of STAFF_ROLES) {
      const visible = idsFor(role);
      const expected = role === "owner" || role === "manager";

      expect(visible.includes("settings")).toBe(expected);
      expect(visible.includes("audit_logs")).toBe(expected);
    }
  });

  it("drops a section when the role can see none of its items", () => {
    const sections = visibleSectionsFor("marketing");

    expect(sections.map((section) => section.id)).not.toContain("system");
    expect(sections.every((section) => section.items.length > 0)).toBe(true);
  });

  it("keeps every section for the owner", () => {
    expect(visibleSectionsFor("owner")).toHaveLength(NAV_SECTIONS.length);
  });

  it("resolves a module by path and rejects unknown paths", () => {
    expect(findNavItem("/admin/orders")?.id).toBe("orders");
    expect(findNavItem("/admin/does-not-exist")).toBeUndefined();
    expect(findNavItem("/admin")).toBeDefined();
  });

  it("agrees with canSeeItem for every role/module pair", () => {
    const items = NAV_SECTIONS.flatMap((section) => section.items);

    for (const role of STAFF_ROLES) {
      const visibleIds = new Set(idsFor(role));

      for (const item of items) {
        expect(visibleIds.has(item.id)).toBe(canSeeItem(item, role));
      }
    }
  });
});

describe("active path matching", () => {
  it("treats a module path and its descendants as active", () => {
    expect(isActivePath("/admin/orders", "/admin/orders")).toBe(true);
    expect(isActivePath("/admin/orders", "/admin/orders/42")).toBe(true);
    expect(isActivePath("/admin/orders", "/admin/orders-archive")).toBe(false);
  });

  it("keeps the dashboard exact-only so it does not light up everywhere", () => {
    expect(isActivePath("/admin", "/admin")).toBe(true);
    expect(isActivePath("/admin", "/admin/orders")).toBe(false);
  });

  it("resolves the deepest module for a nested path", () => {
    expect(moduleForPath("/admin/products/42/variants")?.id).toBe("products");
    expect(moduleForPath("/admin/audit-logs")?.id).toBe("audit_logs");
  });

  it("lets a role open a module only when it is in its visible set", () => {
    expect(canOpenPath("owner", "/admin/settings")).toBe(true);
    expect(canOpenPath("marketing", "/admin/settings")).toBe(false);
    expect(canOpenPath("fulfillment", "/admin/customers")).toBe(false);
    expect(canOpenPath("fulfillment", "/admin/products")).toBe(true);
  });

  it("publishes the BRD module counts 10/10/4/6", () => {
    expect(idsFor("owner")).toHaveLength(10);
    expect(idsFor("manager")).toHaveLength(10);
    expect(idsFor("fulfillment")).toEqual([
      "dashboard",
      "orders",
      "products",
      "inventory",
    ]);
    expect(idsFor("marketing")).toEqual([
      "dashboard",
      "products",
      "collections",
      "customers",
      "discounts",
      "campaigns",
    ]);
  });
});
