import { describe, expect, it } from "vitest";

import { computeDiff } from "@/orpc/audit-helper.ts";

describe("Audit Helper - computeDiff (TASK-10.1c)", () => {
  it("returns null for both oldValues and newValues when objects are identical", () => {
    const before = { title: "Product A", price: 100000, status: "active" };
    const after = { title: "Product A", price: 100000, status: "active" };

    const diff = computeDiff(before, after);
    expect(diff.oldValues).toBeNull();
    expect(diff.newValues).toBeNull();
  });

  it("extracts only modified fields, omitting identical fields", () => {
    const before = {
      title: "Product A",
      price: 100000,
      status: "active",
      vendor: "Brand X",
    };
    const after = {
      title: "Product A - Renamed",
      price: 120000,
      status: "active",
      vendor: "Brand X",
    };

    const diff = computeDiff(before, after);
    expect(diff.oldValues).toEqual({
      title: "Product A",
      price: 100000,
    });
    expect(diff.newValues).toEqual({
      title: "Product A - Renamed",
      price: 120000,
    });
    expect(diff.oldValues).not.toHaveProperty("status");
    expect(diff.oldValues).not.toHaveProperty("vendor");
    expect(diff.newValues).not.toHaveProperty("status");
    expect(diff.newValues).not.toHaveProperty("vendor");
  });

  it("handles newly added and removed keys", () => {
    const before = { a: 1, b: 2 };
    const after = { a: 1, c: 3 };

    const diff = computeDiff(before, after);
    expect(diff.oldValues).toEqual({ b: 2 });
    expect(diff.newValues).toEqual({ c: 3 });
  });
});
