import { describe, expect, it } from "vitest";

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
});
