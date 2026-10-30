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
  /**
   * Read keys one by one, never the whole `import.meta.env` object: Vite
   * inlines that object **as a literal**, so every `VITE_*` variable present
   * when the bundle is built would ship to the browser whether or not this
   * contract declares it. Listing the keys keeps the client payload limited to
   * what is actually part of the contract.
   */
  runtimeEnv: {
    VITE_APP_TITLE: import.meta.env.VITE_APP_TITLE,
  },
  emptyStringAsUndefined: true,
});
