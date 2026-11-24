import { oo } from "@orpc/openapi";
import { ORPCError, os } from "@orpc/server";
import { createHash, timingSafeEqual } from "node:crypto";

import { db } from "@/db/index.ts";
import type { staffMembers, stores } from "@/db/schema.ts";
import { serverEnv } from "@/env/server.ts";
import { auth } from "@/lib/auth";
import {
  canAccessCustomerDirectory,
  canAccessModule,
  canManageOrders,
  canManageStoreFinancials,
  canMutateCatalog,
  canMutateInventory,
  canViewFinancials,
  getAccessibleModules,
  getRolePermissions,
} from "@/orpc/rbac.ts";
import type { ModuleId } from "@/orpc/rbac.ts";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  image?: string | null;
}

export interface ORPCContext {
  headers?: Headers;
  user?: AuthenticatedUser;
  staff?: typeof staffMembers.$inferSelect;
  store?: typeof stores.$inferSelect;
}

export const publicProcedure = os.$context<ORPCContext>();

/**
 * Server-to-server authentication middleware for Storefront Public API (S-3 / TASK-12.3).
 * Verifies the `x-storefront-key` header using constant-time SHA-256 digest comparison.
 */
const storefrontAuthMiddleware = os
  .$context<ORPCContext>()
  .middleware(async ({ context, next }) => {
    const configuredKey = (
      serverEnv.STOREFRONT_API_KEY ?? process.env.STOREFRONT_API_KEY
    )?.trim();

    if (!configuredKey) {
      throw new ORPCError("UNAUTHORIZED", {
        message: "Storefront API key is not configured on server",
      });
    }

    const headers = context.headers;
    const providedKey = headers?.get("x-storefront-key");

    if (!providedKey) {
      throw new ORPCError("UNAUTHORIZED", {
        message: "Missing x-storefront-key header",
      });
    }

    // Hash both to fixed 32-byte sha256 digests before timingSafeEqual
    // Prevents length mismatch throwing and eliminates side-channel timing leaks.
    const a = createHash("sha256").update(providedKey).digest();
    const b = createHash("sha256").update(configuredKey).digest();

    if (!timingSafeEqual(a, b)) {
      throw new ORPCError("UNAUTHORIZED", {
        message: "Invalid x-storefront-key",
      });
    }

    return next();
  });

export const storefrontMiddleware = storefrontAuthMiddleware;

export const storefrontProcedure = publicProcedure.use(storefrontMiddleware);

export const protectedProcedure = publicProcedure.use(
  async ({ context, next }) => {
    if (context.user) {
      return next({
        context: {
          ...context,
          user: context.user,
        },
      });
    }

    if (!context.headers) {
      throw new ORPCError("UNAUTHORIZED", {
        message: "Missing request headers",
      });
    }

    const session = await auth.api.getSession({
      headers: context.headers,
    });

    if (!session?.user) {
      throw new ORPCError("UNAUTHORIZED", {
        message: "Authentication required",
      });
    }

    return next({
      context: {
        ...context,
        user: session.user,
        session: session.session,
      },
    });
  },
);

/**
 * Resolves the signed-in user's staff row and store, and rejects a suspended
 * account. Split out of the `staffProcedure` chain only so `oo.spec` can carry
 * the OpenAPI annotation below; the body is unchanged.
 */
const staffMembershipMiddleware = os
  .$context<ORPCContext & { user: AuthenticatedUser }>()
  .middleware(async ({ context, next }) => {
    let staffRecord = context.staff;
    let storeRecord = context.store;

    if (!staffRecord || !storeRecord) {
      const found = await db.query.staffMembers.findFirst({
        where: (table, { eq }) => eq(table.userId, context.user.id),
        with: {
          store: true,
        },
      });

      if (!found) {
        throw new ORPCError("NOT_FOUND", {
          message: "Staff member or store profile not found",
        });
      }

      staffRecord = found;
      storeRecord = found.store;
    }

    if (staffRecord.status === "suspended") {
      throw new ORPCError("FORBIDDEN", {
        message: "Staff account is suspended",
      });
    }

    return next({
      context: {
        ...context,
        staff: staffRecord,
        store: storeRecord,
        accessibleModules: getAccessibleModules(staffRecord.role),
        permissions: getRolePermissions(staffRecord.role),
      },
    });
  });

/**
 * OpenAPI only (TASK-16.4). `oo.spec` wraps a middleware in a proxy carrying
 * extra operation fields; the generator reads them off the procedure's
 * middleware chain (`applyCustomOpenAPIOperation` over
 * `contract["~orpc"].middlewares`) and an operation's own `security` replaces
 * the document's top-level array instead of merging with it — both measured on
 * `@orpc/openapi` 1.15.0. The middleware itself runs unchanged.
 *
 * Annotating this one middleware covers every admin path, because all of them
 * are built from `staffProcedure` (directly, or through `requireModule` /
 * `requireCatalogWrite` / …) and a flattened alias such as `/listOrders` is the
 * same procedure object as its nested `/orders/list`.
 *
 * Contract-first procedures cannot use this hook: the generator reads their
 * `route.spec` off the contract, so the four storefront paths declare their
 * scheme in `src/orpc/contract/storefront.ts` instead.
 */
export const staffProcedure = protectedProcedure.use(
  oo.spec(staffMembershipMiddleware, {
    security: [{ sessionCookie: [] }],
  }),
);

export const requireModule = (module: ModuleId) =>
  staffProcedure.use(async ({ context, next }) => {
    if (!canAccessModule(context.staff.role, module)) {
      throw new ORPCError("FORBIDDEN", {
        message: `Role '${context.staff.role}' is not authorized to access module '${module}'`,
      });
    }

    return next({ context });
  });

export const requireCatalogWrite = staffProcedure.use(
  async ({ context, next }) => {
    if (!canMutateCatalog(context.staff.role)) {
      throw new ORPCError("FORBIDDEN", {
        message: `Role '${context.staff.role}' has view-only access to catalog`,
      });
    }

    return next({ context });
  },
);

export const requireCustomerDirectory = staffProcedure.use(
  async ({ context, next }) => {
    if (!canAccessCustomerDirectory(context.staff.role)) {
      throw new ORPCError("FORBIDDEN", {
        message: `Role '${context.staff.role}' customer access is limited to order context only`,
      });
    }

    return next({ context });
  },
);

export const requireInventoryWrite = staffProcedure.use(
  async ({ context, next }) => {
    if (!canMutateInventory(context.staff.role)) {
      throw new ORPCError("FORBIDDEN", {
        message: `Role '${context.staff.role}' has view-only access to inventory`,
      });
    }

    return next({ context });
  },
);

export const requireOrderManage = staffProcedure.use(
  async ({ context, next }) => {
    if (!canManageOrders(context.staff.role)) {
      throw new ORPCError("FORBIDDEN", {
        message: `Role '${context.staff.role}' is not authorized to create or manage orders`,
      });
    }

    return next({ context });
  },
);

export const requireFinancialView = staffProcedure.use(
  async ({ context, next }) => {
    if (!canViewFinancials(context.staff.role)) {
      throw new ORPCError("FORBIDDEN", {
        message: `Role '${context.staff.role}' is not authorized to view store financials`,
      });
    }

    return next({ context });
  },
);

/**
 * Owner-only write access to store-financial configuration — payment methods
 * and gateway credentials, per BA's decision of 2026-11-12 (TASK-15.10).
 *
 * Deliberately stricter than `requireModule("settings")`: a manager may read
 * settings (`settings:partial`) but must not change the surface that holds
 * payment credentials. Viewing stays on `requireFinancialView` so a manager can
 * still see how the store is configured.
 */
export const requireStoreFinancialsWrite = staffProcedure.use(
  async ({ context, next }) => {
    if (!canManageStoreFinancials(context.staff.role)) {
      throw new ORPCError("FORBIDDEN", {
        message: `Role '${context.staff.role}' is not authorized to change store financial settings`,
      });
    }

    return next({ context });
  },
);
