import { config } from "dotenv";
import { and, eq } from "drizzle-orm";
import { resolve } from "node:path";

import { db } from "@/db/index.ts";
import { locations, staffMembers, stores } from "@/db/schema.ts";
import { auth } from "@/lib/auth.ts";

// Preload .env.local before importing modules that validate serverEnv
config({
  path: [
    resolve(process.cwd(), ".env.local"),
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "..", ".env.local"),
    resolve(process.cwd(), "..", "..", ".env.local"),
  ],
  quiet: true,
});

export interface SeedOptions {
  ownerEmail?: string;
  ownerPassword?: string;
  ownerName?: string;
  storeName?: string;
}

export interface SeedResult {
  storeId: string;
  locationId: string;
  userId: string;
  staffId: string;
  createdNewUser: boolean;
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
 */
export const seed = async (opts?: SeedOptions): Promise<SeedResult> => {
  const ownerEmail =
    opts?.ownerEmail || process.env.OWNER_EMAIL?.trim() || "owner@example.com";
  const ownerPassword =
    opts?.ownerPassword || process.env.OWNER_PASSWORD || "Owner-2026!";
  const ownerName =
    opts?.ownerName || process.env.OWNER_NAME?.trim() || "Shop Owner";
  const storeName =
    opts?.storeName || process.env.STORE_NAME?.trim() || "Shop của tôi";

  // 1. Ensure default store
  let store = await db.query.stores.findFirst();
  if (!store) {
    const [newStore] = await db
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
  let location = await db.query.locations.findFirst({
    where: (table) => eq(table.isActive, true),
  });
  if (!location) {
    const [newLocation] = await db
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

  // 3. Ensure owner user via better-auth
  let userRecord = await db.query.user.findFirst({
    where: (table) => eq(table.email, ownerEmail),
  });
  let createdNewUser = false;

  if (!userRecord) {
    await auth.api.signUpEmail({
      body: {
        email: ownerEmail,
        password: ownerPassword,
        name: ownerName,
      },
    });

    userRecord = await db.query.user.findFirst({
      where: (table) => eq(table.email, ownerEmail),
    });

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
  let staff = await db.query.staffMembers.findFirst({
    where: (table) =>
      and(eq(table.userId, userRecord.id), eq(table.storeId, store.id)),
  });

  if (!staff) {
    const [newStaff] = await db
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
    const [updatedStaff] = await db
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

  return {
    storeId: store.id,
    locationId: location.id,
    userId: userRecord.id,
    staffId: staff.id,
    createdNewUser,
  };
};

// Auto-run if executed directly via CLI
if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("seed.ts")
) {
  seed()
    .then(() => {
      console.log("[seed] Database seeding completed successfully");
      process.exit(0);
    })
    .catch((err: unknown) => {
      console.error("[seed] Failed:", err);
      process.exit(1);
    });
}
