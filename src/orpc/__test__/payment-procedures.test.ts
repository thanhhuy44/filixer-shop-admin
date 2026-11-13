import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import { sanitizeSettingsJson } from "@/orpc/router/payments.ts";

describe("Payment Methods & Secret Isolation", () => {
  it("strictly enforces provider key allowlist and drops unapproved keys", () => {
    const vnpayInput = {
      tmnCode: "DEMOV210",
      isSandbox: true,
      vnpayHashSecret: "qc-should-not-survive",
      secureSecret: "another-secret",
      unknownField: "malicious-data",
    };

    const sanitized = sanitizeSettingsJson("vnpay", vnpayInput);

    expect(sanitized.tmnCode).toBe("DEMOV210");
    expect(sanitized.isSandbox).toBe(true);

    // Unlisted keys are stripped
    expect(sanitized.vnpayHashSecret).toBeUndefined();
    expect(sanitized.secureSecret).toBeUndefined();
    expect(sanitized.unknownField).toBeUndefined();
  });

  it("strips any field value matching the active VNPAY_HASH_SECRET environment variable", () => {
    const testSecret = "QcTestSecretValue-2026!";
    process.env.VNPAY_HASH_SECRET = testSecret;

    const codInput = {
      instructions: testSecret,
      note: "some innocent note",
    };

    const sanitized = sanitizeSettingsJson("cod", codInput);

    // Note is not in COD allowlist -> dropped
    expect(sanitized.note).toBeUndefined();
    // Instructions contained the exact active secret -> stripped!
    expect(sanitized.instructions).toBeUndefined();

    delete process.env.VNPAY_HASH_SECRET;
  });

  it("strips fields even if active secret is nested inside an object structure", () => {
    const testSecret = "QcTestSecretValue-2026!";
    process.env.VNPAY_HASH_SECRET = testSecret;

    const bankInput = {
      bankName: { note: testSecret },
      accountNumber: "1234567890",
    };

    const sanitized = sanitizeSettingsJson("bank_transfer", bankInput);
    expect(sanitized.bankName).toBeUndefined();
    expect(sanitized.accountNumber).toBe("1234567890");

    delete process.env.VNPAY_HASH_SECRET;
  });
});

describe("Payment configuration is owner-only (TASK-15.10)", () => {
  const mockStoreId = "10000000-0000-4000-a000-000000000001";
  const mockStore = {
    id: mockStoreId,
    name: "Filixer Store",
    currency: "VND",
    locale: "vi-VN",
    timezone: "Asia/Ho_Chi_Minh",
    contactEmail: "admin@filixer.uk",
    weightUnit: "kg",
    dimensionUnit: "cm",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  };

  const contextFor = (role: StaffRole) => ({
    user: {
      id: "00000000-0000-4000-a000-000000000001",
      email: "staff@filixer.uk",
      name: "Staff Member",
    },
    staff: {
      id: "20000000-0000-4000-a000-000000000001",
      userId: "00000000-0000-4000-a000-000000000001",
      storeId: mockStoreId,
      role,
      status: "active" as const,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-01T00:00:00Z"),
    },
    store: mockStore,
  });

  const validInput = {
    provider: "vnpay" as const,
    title: "VNPay",
    isEnabled: true,
  };

  it("forbids a manager from changing payment configuration without writing", async () => {
    const { updatePaymentMethod } = await import("@/orpc/router/payments.ts");
    const client = createProcedureClient(updatePaymentMethod, {
      context: () => contextFor("manager"),
    });
    const insertSpy = vi.spyOn(db, "insert");

    await expect(client(validInput)).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: expect.stringContaining(
        "not authorized to change store financial",
      ),
    });

    expect(insertSpy).not.toHaveBeenCalled();
    insertSpy.mockRestore();
  });

  it("forbids fulfillment and marketing too — no module access at all", async () => {
    const { updatePaymentMethod } = await import("@/orpc/router/payments.ts");

    for (const role of ["fulfillment", "marketing"] as const) {
      const client = createProcedureClient(updatePaymentMethod, {
        context: () => contextFor(role),
      });

      await expect(client(validInput)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    }
  });

  it("still lets a manager read the configuration — without seeding a row", async () => {
    const { listPaymentMethods } = await import("@/orpc/router/payments.ts");
    const client = createProcedureClient(listPaymentMethods, {
      context: () => contextFor("manager"),
    });

    const findManySpy = vi
      .spyOn(db.query.paymentMethods, "findMany")
      .mockResolvedValue([] as never);
    const insertSpy = vi.spyOn(db, "insert");

    await expect(client({})).resolves.toEqual([]);

    // Reading is allowed (`settings:partial`), but filling in the default
    // providers is a write, so a manager must not trigger it.
    expect(insertSpy).not.toHaveBeenCalled();

    findManySpy.mockRestore();
    insertSpy.mockRestore();
  });
});
