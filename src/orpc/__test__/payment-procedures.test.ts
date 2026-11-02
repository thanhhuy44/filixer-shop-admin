import { describe, expect, it } from "vitest";

import { sanitizeSettingsJson } from "@/orpc/router/payments.ts";

describe("Payment Methods & Secret Isolation", () => {
  it("strictly strips any secret keys from settingsJson", () => {
    const inputSettings = {
      vnp_TmnCode: "FILIXER01",
      is_sandbox: true,
      vnp_HashSecret: "SUPER_SECRET_KEY_123",
      hashSecret: "ANOTHER_SECRET",
      secret: "TOP_SECRET",
      hash_secret: "SENSITIVE",
      bank_name: "Vietcombank",
      account_number: "19036789999999",
    };

    const sanitized = sanitizeSettingsJson(inputSettings);

    expect(sanitized.vnp_TmnCode).toBe("FILIXER01");
    expect(sanitized.is_sandbox).toBe(true);
    expect(sanitized.bank_name).toBe("Vietcombank");
    expect(sanitized.account_number).toBe("19036789999999");

    // All secret keys must be completely removed
    expect(sanitized.vnp_HashSecret).toBeUndefined();
    expect(sanitized.hashSecret).toBeUndefined();
    expect(sanitized.secret).toBeUndefined();
    expect(sanitized.hash_secret).toBeUndefined();

    // Verify string representation does not leak any secret values
    const stringified = JSON.stringify(sanitized);
    expect(stringified).not.toContain("SUPER_SECRET_KEY_123");
    expect(stringified).not.toContain("ANOTHER_SECRET");
  });
});
