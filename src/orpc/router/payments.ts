import { ORPCError } from "@orpc/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/index.ts";
import { paymentMethods } from "@/db/schema.ts";
import { serverEnv } from "@/env/server.ts";
import {
  requireModule,
  requireStoreFinancialsWrite,
} from "@/orpc/procedure.ts";
import { canManageStoreFinancials } from "@/orpc/rbac.ts";
import {
  PaymentMethodOutputSchema,
  PaymentProviderSchema,
  UpdatePaymentMethodInputSchema,
} from "@/orpc/schema/payment.ts";

const DEFAULT_METHODS = [
  {
    provider: "cod" as const,
    title: "Thanh toán khi nhận hàng (COD)",
    description:
      "Khách hàng kiểm tra hàng và thanh toán tiền mặt trực tiếp cho nhân viên giao hàng khi nhận bưu kiện.",
    isEnabled: false,
    settingsJson: {
      instructions:
        "Khách hàng kiểm tra hàng và thanh toán tiền mặt trực tiếp cho nhân viên giao hàng khi nhận bưu kiện.",
    },
  },
  {
    provider: "bank_transfer" as const,
    title: "Chuyển khoản qua tài khoản ngân hàng & Mã VietQR",
    description:
      "Chuyển khoản thanh toán nhanh qua mã VietQR hoặc số tài khoản ngân hàng chính thức.",
    isEnabled: false,
    settingsJson: {
      bank_name: "",
      account_number: "",
      account_holder: "",
      branch: "",
      transfer_syntax: "DH{order_number}",
    },
  },
  {
    provider: "vnpay" as const,
    title: "Cổng thanh toán điện tử VNPay (Thẻ ATM, QR, Visa/Mastercard)",
    description: "Thanh toán trực tuyến bảo mật qua cổng thanh toán VNPay.",
    isEnabled: false,
    settingsJson: {
      vnp_TmnCode: "",
      is_sandbox: true,
    },
  },
];

const ALLOWED_KEYS_BY_PROVIDER: Record<string, readonly string[]> = {
  cod: ["instructions"],
  bank_transfer: [
    "bankName",
    "bank_name",
    "accountNumber",
    "account_number",
    "accountHolder",
    "account_holder",
    "branch",
    "transferSyntax",
    "transfer_syntax",
  ],
  vnpay: ["tmnCode", "vnp_TmnCode", "isSandbox", "is_sandbox"],
};

/**
 * Sanitizes settingsJson via strict per-provider key allowlisting, and strips
 * any value exactly matching active VNPAY_HASH_SECRET to guarantee zero leakage.
 */
export const sanitizeSettingsJson = (
  provider: string,
  settings: Record<string, unknown>,
): Record<string, unknown> => {
  const allowedKeys = ALLOWED_KEYS_BY_PROVIDER[provider] ?? [];
  const sanitized: Record<string, unknown> = {};
  const serverSecret = (
    serverEnv.VNPAY_HASH_SECRET ?? process.env.VNPAY_HASH_SECRET
  )?.trim();

  for (const [key, value] of Object.entries(settings)) {
    // 1. Strict allowlist check: drop any unexpected key (e.g. vnpayHashSecret, secureSecret, etc.)
    if (!allowedKeys.includes(key)) {
      continue;
    }

    // 2. Secret value inspection: check scalar or nested object representations
    const serialized = (JSON.stringify(value) as string | undefined) ?? "";
    if (serverSecret && serialized.includes(serverSecret)) {
      console.warn(
        `[payments] Security warning: Key "${key}" contained active VNPAY_HASH_SECRET. Stripped from persistence.`,
      );
      continue;
    }

    sanitized[key] = value;
  }

  return sanitized;
};

export const listPaymentMethods = requireModule("settings")
  .output(z.array(PaymentMethodOutputSchema))
  .handler(async ({ context }) => {
    let existing = await db.query.paymentMethods.findMany({
      orderBy: [asc(paymentMethods.provider)],
    });

    // Lazily bootstrap default providers if table is empty. Seeding writes to
    // the payment table, so it is limited to a role that may change payment
    // configuration at all (TASK-15.10): a manager reading settings must not
    // cause a row to appear.
    if (existing.length === 0 && canManageStoreFinancials(context.staff.role)) {
      await db
        .insert(paymentMethods)
        .values(DEFAULT_METHODS)
        .onConflictDoNothing();

      existing = await db.query.paymentMethods.findMany({
        orderBy: [asc(paymentMethods.provider)],
      });
    }

    return existing.map((pm) => ({
      id: pm.id,
      provider: pm.provider,
      title: pm.title,
      description: pm.description,
      isEnabled: pm.isEnabled,
      settingsJson: sanitizeSettingsJson(
        pm.provider,
        pm.settingsJson as Record<string, unknown>,
      ),
      updatedAt: pm.updatedAt.toISOString(),
    }));
  });

export const getPaymentConfig = requireModule("settings")
  .input(z.object({ provider: PaymentProviderSchema }))
  .output(PaymentMethodOutputSchema)
  .handler(async ({ input, context }) => {
    let method = await db.query.paymentMethods.findFirst({
      where: (table) => eq(table.provider, input.provider),
    });

    // Same rule as the list bootstrap: filling in a missing default is a write,
    // so only a role allowed to change payment configuration may trigger it.
    if (!method && canManageStoreFinancials(context.staff.role)) {
      const def = DEFAULT_METHODS.find((m) => m.provider === input.provider);
      if (def) {
        const inserted = await db
          .insert(paymentMethods)
          .values(def)
          .returning();
        method = inserted[0];
      }
    }

    if (!method) {
      throw new ORPCError("NOT_FOUND", {
        message: `Payment method '${input.provider}' not found`,
      });
    }

    return {
      id: method.id,
      provider: method.provider,
      title: method.title,
      description: method.description,
      isEnabled: method.isEnabled,
      settingsJson: sanitizeSettingsJson(
        method.provider,
        method.settingsJson as Record<string, unknown>,
      ),
      updatedAt: method.updatedAt.toISOString(),
    };
  });

/**
 * Owner-only (BA, 2026-11-12; TASK-15.10). This procedure writes the
 * payment-method row that carries gateway configuration, and it accepts the
 * `settingsJson` surface where credentials live. A manager keeps read access to
 * the same data through `listMethods`/`getConfig`, but must not change it — so
 * the guard is `requireStoreFinancialsWrite`, not `requireModule("settings")`.
 */
export const updatePaymentMethod = requireStoreFinancialsWrite
  .input(UpdatePaymentMethodInputSchema)
  .output(PaymentMethodOutputSchema)
  .handler(async ({ input }) => {
    const updates: Partial<typeof paymentMethods.$inferInsert> = {};
    if (input.title !== undefined) updates.title = input.title;
    if (input.description !== undefined)
      updates.description = input.description;
    if (input.isEnabled !== undefined) updates.isEnabled = input.isEnabled;
    if (input.settingsJson !== undefined) {
      updates.settingsJson = sanitizeSettingsJson(
        input.provider,
        input.settingsJson,
      );
    }

    // Upsert method by provider
    const updated = await db
      .insert(paymentMethods)
      .values({
        provider: input.provider,
        title: input.title ?? input.provider.toUpperCase(),
        description: input.description ?? null,
        isEnabled: input.isEnabled ?? false,
        settingsJson: updates.settingsJson ?? {},
      })
      .onConflictDoUpdate({
        target: paymentMethods.provider,
        set: updates,
      })
      .returning();

    const record = updated[0];
    return {
      id: record.id,
      provider: record.provider,
      title: record.title,
      description: record.description,
      isEnabled: record.isEnabled,
      settingsJson: sanitizeSettingsJson(
        record.provider,
        record.settingsJson as Record<string, unknown>,
      ),
      updatedAt: record.updatedAt.toISOString(),
    };
  });

export const paymentsRouter = {
  listMethods: listPaymentMethods,
  getConfig: getPaymentConfig,
  updateMethod: updatePaymentMethod,
};
