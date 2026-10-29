import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

/**
 * Client-visible environment contract.
 *
 * Vite only exposes variables prefixed with `VITE_`, and they are inlined at
 * build time, so this file must never import `./server`.
 *
 * @see https://env.t3.gg/docs/core
 */
export const clientEnv = createEnv({
  clientPrefix: "VITE_",
  client: {
    VITE_APP_TITLE: z.string().min(1).optional(),
  },
  runtimeEnv: import.meta.env,
  emptyStringAsUndefined: true,
});
