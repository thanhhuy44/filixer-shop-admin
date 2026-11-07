import { describe, expect, it } from "vitest";

import { getTestDatabaseUrl } from "@/test/db-url.ts";

describe("db-url safety helper", () => {
  const original = process.env.QC_TEST_DATABASE_URL;

  it("returns undefined when QC_TEST_DATABASE_URL is not set", () => {
    delete process.env.QC_TEST_DATABASE_URL;
    expect(getTestDatabaseUrl()).toBeUndefined();
  });

  it("returns undefined when QC_TEST_DATABASE_URL is empty string", () => {
    process.env.QC_TEST_DATABASE_URL = "   ";
    expect(getTestDatabaseUrl()).toBeUndefined();
  });

  it("fails-closed and throws error when URL points to primary database 'shop_admin'", () => {
    process.env.QC_TEST_DATABASE_URL =
      "postgres://postgres:postgres@localhost:5432/shop_admin";
    expect(() => getTestDatabaseUrl()).toThrow(/CRITICAL SAFETY DENIAL/);

    process.env.QC_TEST_DATABASE_URL =
      "postgresql://user:pass@127.0.0.1:5432/shop_admin?sslmode=disable";
    expect(() => getTestDatabaseUrl()).toThrow(/CRITICAL SAFETY DENIAL/);
  });

  it("returns valid test database URL when pointing to dedicated test database", () => {
    const validUrl =
      "postgres://postgres:postgres@localhost:5432/qc_s1_db?sslmode=disable";
    process.env.QC_TEST_DATABASE_URL = validUrl;
    expect(getTestDatabaseUrl()).toBe(validUrl);
  });

  // Restore env
  if (original) {
    process.env.QC_TEST_DATABASE_URL = original;
  } else {
    delete process.env.QC_TEST_DATABASE_URL;
  }
});
