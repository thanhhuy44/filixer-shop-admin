import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { db } from "@/db/index.ts";
import type * as schema from "@/db/schema.ts";
import { locations, staffMembers, stores, user } from "@/db/schema.ts";
import { seedAoDaiCatalog } from "@/db/seed-catalog.ts";
import { seedParityCatalog } from "@/db/seed-parity.ts";
import { auth } from "@/lib/auth.ts";

import "./seed-env.ts";

export interface SeedOptions {
  ownerEmail?: string;
  ownerPassword?: string;
  ownerName?: string;
  storeName?: string;
  withDemoParity?: boolean;
  database?: NodePgDatabase<typeof schema>;
}

export interface SeedResult {
  storeId: string;
  locationId: string;
  userId: string;
  staffId: string;
  createdNewUser: boolean;
  seededProducts: number;
  seededVariants: number;
  totalProducts?: number;
  totalOrders?: number;
}

/**
 * Idempotent database seeder for Shop Admin.
 *
 * Bootstraps the minimum necessary data to operate the admin console:
 * 1. Default store configuration (stores).
 * 2. Primary active fulfillment warehouse (locations).
 * 3. Initial Owner user account via better-auth signUpEmail (hashed password in account table).
 * 4. Active Owner staff membership record (staff_members).
 *
 * Fully idempotent: re-running against an existing database detects already existing
 * records and performs no duplicate inserts. Never logs sensitive credentials.
 * Mandatory environment variables: OWNER_EMAIL and OWNER_PASSWORD (no hardcoded defaults).
 */
export const seed = async (opts?: SeedOptions): Promise<SeedResult> => {
  const database = opts?.database ?? db;
  const ownerEmail =
    opts?.ownerEmail?.trim() || process.env.OWNER_EMAIL?.trim();
  const ownerPassword = opts?.ownerPassword || process.env.OWNER_PASSWORD;

  if (!ownerEmail || !ownerPassword) {
    throw new Error(
      "OWNER_EMAIL and OWNER_PASSWORD are required to run the seeder",
    );
  }

  const ownerName =
    opts?.ownerName?.trim() || process.env.OWNER_NAME?.trim() || "Chủ shop";
  const storeName =
    opts?.storeName?.trim() || process.env.STORE_NAME?.trim() || "Shop của tôi";

  // 1. Ensure default store
  let store = await database.query.stores.findFirst();
  if (!store) {
    const [newStore] = await database
      .insert(stores)
      .values({
        name: storeName,
        currency: "VND",
        locale: "vi-VN",
        timezone: "Asia/Ho_Chi_Minh",
        weightUnit: "kg",
        dimensionUnit: "cm",
      })
      .returning();
    store = newStore;
    console.log(`[seed] Created default store: "${store.name}" (${store.id})`);
  } else {
    console.log(`[seed] Existing store found: "${store.name}" (${store.id})`);
  }

  // 2. Ensure default fulfillment location
  let location = await database.query.locations.findFirst({
    where: (table) => eq(table.isActive, true),
  });
  if (!location) {
    const [newLocation] = await database
      .insert(locations)
      .values({
        name: "Kho mặc định",
        addressLine1: "Hồ Chí Minh",
        country: "VN",
        isActive: true,
        isFulfillmentOrigin: true,
      })
      .returning();
    location = newLocation;
    console.log(
      `[seed] Created default location: "${location.name}" (${location.id})`,
    );
  } else {
    console.log(
      `[seed] Existing location found: "${location.name}" (${location.id})`,
    );
  }

  // 3. Ensure owner user via better-auth or direct insert on custom database
  let userRecord = await database.query.user.findFirst({
    where: (table) => eq(table.email, ownerEmail),
  });
  let createdNewUser = false;

  if (!userRecord) {
    if (opts?.database) {
      const [newUser] = await database
        .insert(user)
        .values({
          email: ownerEmail,
          name: ownerName,
          emailVerified: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();
      userRecord = newUser;
    } else {
      await auth.api.signUpEmail({
        body: {
          email: ownerEmail,
          password: ownerPassword,
          name: ownerName,
        },
      });

      userRecord = await database.query.user.findFirst({
        where: (table) => eq(table.email, ownerEmail),
      });
    }

    if (!userRecord) {
      throw new Error(
        `Failed to retrieve user after signUpEmail for ${ownerEmail}`,
      );
    }

    createdNewUser = true;
    console.log(
      `[seed] Created initial owner user: "${ownerEmail}" (${userRecord.id})`,
    );
  } else {
    console.log(
      `[seed] Existing user found: "${ownerEmail}" (${userRecord.id})`,
    );
  }

  // 4. Ensure owner role in staff_members
  let staff = await database.query.staffMembers.findFirst({
    where: (table) =>
      and(eq(table.userId, userRecord.id), eq(table.storeId, store.id)),
  });

  if (!staff) {
    const [newStaff] = await database
      .insert(staffMembers)
      .values({
        userId: userRecord.id,
        storeId: store.id,
        role: "owner",
        status: "active",
      })
      .returning();
    staff = newStaff;
    console.log(
      `[seed] Assigned owner staff role to "${ownerEmail}" (${staff.id})`,
    );
  } else if (staff.role !== "owner" || staff.status !== "active") {
    const [updatedStaff] = await database
      .update(staffMembers)
      .set({
        role: "owner",
        status: "active",
        updatedAt: new Date(),
      })
      .where(eq(staffMembers.id, staff.id))
      .returning();
    staff = updatedStaff;
    console.log(`[seed] Updated staff member "${ownerEmail}" to role "owner"`);
  } else {
    console.log(
      `[seed] Existing owner staff record confirmed for "${ownerEmail}"`,
    );
  }

  // 5. Ensure Áo Dài catalog exists for storefront staging testing (TASK-12.7 / S-7)
  const catalogResult = await seedAoDaiCatalog(database, {
    locationId: location.id,
    staffId: staff.id,
  });

  // 6. Ensure full demo parity catalog when requested (TASK-11.1: 50 products, 10 collections, 100 orders, 3 warehouses)
  let parityResult = { productsCount: 0, variantsCount: 0, ordersCount: 0 };
  if (opts?.withDemoParity) {
    parityResult = await seedParityCatalog(database, {
      storeId: store.id,
      staffId: staff.id,
    });
  }

  return {
    storeId: store.id,
    locationId: location.id,
    userId: userRecord.id,
    staffId: staff.id,
    createdNewUser,
    seededProducts: catalogResult.seededProducts,
    seededVariants: catalogResult.seededVariants,
    totalProducts: catalogResult.seededProducts + parityResult.productsCount,
    totalOrders: parityResult.ordersCount,
  };
};
