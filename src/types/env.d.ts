/**
 * Extra `import.meta.env` keys the app reads.
 *
 * Vite only inlines variables prefixed with `VITE_`, and `vite/client` types
 * `ImportMetaEnv` with an index signature, so an undeclared key would be `any`.
 * Declaring the one key we read keeps the access typed at the call site.
 *
 * @see https://vite.dev/guide/env-and-mode#env-variables
 */
interface ImportMetaEnv {
  /**
   * Dev-only staff role stub. `owner` makes the admin guard skip `staff.me` so
   * screenshots and design review can see the real shell without a database.
   * Ignored unless `import.meta.env.DEV` is also true.
   */
  readonly VITE_STAFF_STUB?: string;
}
