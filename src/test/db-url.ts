/**
 * Safely resolves test database URL from QC_TEST_DATABASE_URL env var.
 *
 * Rules:
 * 1. Only reads QC_TEST_DATABASE_URL - no fallback to DATABASE_URL.
 * 2. Parses database name from connection string.
 * 3. Throws fail-closed error if database name is 'shop_admin'.
 * 4. Returns undefined when QC_TEST_DATABASE_URL is not set or empty.
 */
export const getTestDatabaseUrl = (): string | undefined => {
  const url = process.env.QC_TEST_DATABASE_URL?.trim();
  if (!url) {
    return undefined;
  }

  let dbName = "";
  try {
    const parsed = new URL(url);
    dbName = parsed.pathname.replace(/^\//, "").split("?")[0] || "";
  } catch {
    const match = url.match(/(?:\/|dbname=)([a-zA-Z0-9_-]+)(?:\?|$|\s)/);
    dbName = match?.[1] || "";
  }

  if (dbName === "shop_admin") {
    throw new Error(
      `CRITICAL SAFETY DENIAL: QC_TEST_DATABASE_URL points to primary database 'shop_admin'. Refusing to run tests against primary database!`,
    );
  }

  return url;
};
