/**
 * Shared constants across database schema, procedures, and API contracts.
 */

/**
 * Hard ceiling on the number of variants a single product may own.
 * Enforced by procedure validation (TASK-2.2) to prevent Cartesian explosion.
 */
export const MAX_VARIANTS_PER_PRODUCT = 100;
