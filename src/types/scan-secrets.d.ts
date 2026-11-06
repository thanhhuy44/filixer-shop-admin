/**
 * Types for the secret-scanning CLI (`scripts/scan-secrets.mjs`).
 *
 * The script is plain ESM so it can run under `node` in the gate before any
 * build tooling is involved. Its unit test imports it directly, so the shape has
 * to be declared somewhere: a wildcard declaration is better than a
 * `@ts-expect-error` on the import, because the assertions then see real types
 * instead of `any` (a silent `any` is how a test stops testing anything).
 */
declare module "*/scripts/scan-secrets.mjs" {
  export interface ScannedSecret {
    readonly name: string;
    readonly value: string;
  }

  export interface ScanResult {
    readonly totalFiles: number;
    readonly hits: readonly string[];
    readonly activeSecretsScanned: number;
    /** False when no secret value was available — an empty hit list then means nothing. */
    readonly verified: boolean;
  }

  export type ScanOutcome = "leak" | "unverified" | "skipped" | "passed";

  export const FORBIDDEN_SECRET_NAMES: readonly string[];
  export const mainCheckoutRoot: () => string | null;
  export const findEnvLocalFile: () => string | null;
  export const collectSecretsToScan: (
    customSecrets?: Readonly<Record<string, string>> | null,
  ) => ScannedSecret[];
  export const runSecretScan: (
    target?:
      | string
      | {
          readonly dir?: string;
          readonly secrets?: Readonly<Record<string, string>>;
        },
    customSecrets?: Readonly<Record<string, string>> | null,
  ) => ScanResult;
  export const decideScanOutcome: (input: {
    readonly hits: readonly string[];
    readonly activeSecretsScanned: number;
    readonly allowUnverified?: boolean;
  }) => ScanOutcome;
}
