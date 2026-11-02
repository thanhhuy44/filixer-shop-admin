import "./seed-env.ts";
import { seed } from "./seed.ts";

seed()
  .then(() => {
    console.log("[seed] Database seeding completed successfully");
    process.exit(0);
  })
  .catch((err: unknown) => {
    console.error("[seed] Failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
