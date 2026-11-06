import "./seed-env.ts";
import { seed } from "./seed.ts";

const withDemoParity =
  process.argv.includes("--parity") || process.env.SEED_DEMO_PARITY === "true";

seed({ withDemoParity })
  .then(() => {
    console.log("[seed] Database seeding completed successfully");
    process.exit(0);
  })
  .catch((err: unknown) => {
    console.error("[seed] Failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
