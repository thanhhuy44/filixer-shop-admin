import { ORPCError } from "@orpc/server";
import { and, asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  customerAddresses,
  customerNotes,
  customers,
  user,
} from "@/db/schema.ts";
import { requireCustomerDirectory } from "@/orpc/procedure.ts";
import {
  AddCustomerAddressInputSchema,
  AddCustomerNoteInputSchema,
  CreateCustomerInputSchema,
  CustomerAddressSchema,
  CustomerDetailSchema,
  CustomerNoteItemSchema,
  GetCustomerDetailInputSchema,
  ListCustomersInputSchema,
  ListCustomersOutputSchema,
  UpdateCustomerInputSchema,
} from "@/orpc/schema/customer.ts";

export const escapeLikePattern = (str: string): string =>
  str.replace(/[%_\\]/g, "\\$&");

const handleDatabaseError = (error: unknown): never => {
  if (typeof error === "object" && error !== null && "code" in error) {
    const pgError = error as {
      code: string;
      constraint?: string;
      detail?: string;
    };
    if (pgError.code === "23505") {
      const constraint = pgError.constraint ?? "";
      if (
        constraint === "customers_email_lower_unique" ||
        constraint.includes("email")
      ) {
        throw new ORPCError("CONFLICT", {
          message: "A customer with this email already exists",
          data: { field: "email" },
        });
      }
      throw new ORPCError("CONFLICT", {
        message: "Unique constraint violation",
      });
    }
  }
  throw error;
};

export const listCustomers = requireCustomerDirectory
  .input(ListCustomersInputSchema)
  .output(ListCustomersOutputSchema)
  .handler(async ({ input }) => {
    const { q, tag, page, limit } = input;
    const offset = (page - 1) * limit;

    const conditions = [];

    if (q && q.trim()) {
      const pattern = `%${escapeLikePattern(q.trim())}%`;
      conditions.push(
        or(
          ilike(customers.firstName, pattern),
          ilike(customers.lastName, pattern),
          ilike(customers.email, pattern),
          ilike(customers.phone, pattern),
          sql`concat(${customers.firstName}, ' ', ${customers.lastName}) ILIKE ${pattern}`,
        )!,
      );
    }

    if (tag && tag.trim()) {
      conditions.push(sql`${tag.trim()} = ANY(${customers.tags})`);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRecord] = await db
      .select({ total: count() })
      .from(customers)
      .where(whereClause);

    const total = Number(totalRecord.total);
    const totalPages = Math.ceil(total / limit) || 1;

    const customerRows = await db
      .select()
      .from(customers)
      .where(whereClause)
      .orderBy(desc(customers.createdAt))
      .limit(limit)
      .offset(offset);

    if (customerRows.length === 0) {
      return {
        items: [],
        total,
        page,
        limit,
        totalPages,
      };
    }

    const customerIds = customerRows.map((c) => c.id);

    // Fetch default addresses for customers in current page
    const defaultAddresses = await db
      .select()
      .from(customerAddresses)
      .where(
        and(
          sql`${customerAddresses.customerId} IN ${customerIds}`,
          eq(customerAddresses.isDefault, true),
        ),
      );

    const defaultAddressMap = new Map(
      defaultAddresses.map((addr) => [addr.customerId, addr]),
    );

    const items = customerRows.map((c) => {
      const defaultAddr = defaultAddressMap.get(c.id);

      return {
        id: c.id,
        firstName: c.firstName,
        lastName: c.lastName,
        email: c.email,
        phone: c.phone,
        tags: c.tags,
        // In MVP, orders are implemented in Phase 7; totalOrders and totalSpent are 0
        totalOrders: 0,
        totalSpent: "0.00",
        defaultAddress: defaultAddr
          ? {
              id: defaultAddr.id,
              customerId: defaultAddr.customerId,
              firstName: defaultAddr.firstName,
              lastName: defaultAddr.lastName,
              company: defaultAddr.company,
              addressLine1: defaultAddr.addressLine1,
              addressLine2: defaultAddr.addressLine2,
              city: defaultAddr.city,
              province: defaultAddr.province,
              country: defaultAddr.country,
              postalCode: defaultAddr.postalCode,
              phone: defaultAddr.phone,
              isDefault: defaultAddr.isDefault,
              createdAt: defaultAddr.createdAt.toISOString(),
              updatedAt: defaultAddr.updatedAt.toISOString(),
            }
          : null,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      };
    });

    return {
      items,
      total,
      page,
      limit,
      totalPages,
    };
  });

export const getCustomerDetail = requireCustomerDirectory
  .input(GetCustomerDetailInputSchema)
  .output(CustomerDetailSchema)
  .handler(async ({ input }) => {
    const customer = await db.query.customers.findFirst({
      where: (t, { eq: opEq }) => opEq(t.id, input.id),
      with: {
        addresses: {
          orderBy: [
            desc(customerAddresses.isDefault),
            desc(customerAddresses.createdAt),
          ],
        },
        notes: {
          orderBy: [desc(customerNotes.createdAt)],
          with: {
            staff: true,
          },
        },
      },
    });

    if (!customer) {
      throw new ORPCError("NOT_FOUND", {
        message: "Customer not found",
      });
    }

    const defaultAddr = customer.addresses.find((a) => a.isDefault) ?? null;

    return {
      id: customer.id,
      firstName: customer.firstName,
      lastName: customer.lastName,
      email: customer.email,
      phone: customer.phone,
      tags: customer.tags,
      // In MVP, orders are in Phase 7; totalOrders and totalSpent are 0
      totalOrders: 0,
      totalSpent: "0.00",
      defaultAddress: defaultAddr
        ? {
            id: defaultAddr.id,
            customerId: defaultAddr.customerId,
            firstName: defaultAddr.firstName,
            lastName: defaultAddr.lastName,
            company: defaultAddr.company,
            addressLine1: defaultAddr.addressLine1,
            addressLine2: defaultAddr.addressLine2,
            city: defaultAddr.city,
            province: defaultAddr.province,
            country: defaultAddr.country,
            postalCode: defaultAddr.postalCode,
            phone: defaultAddr.phone,
            isDefault: defaultAddr.isDefault,
            createdAt: defaultAddr.createdAt.toISOString(),
            updatedAt: defaultAddr.updatedAt.toISOString(),
          }
        : null,
      addresses: customer.addresses.map((a) => ({
        id: a.id,
        customerId: a.customerId,
        firstName: a.firstName,
        lastName: a.lastName,
        company: a.company,
        addressLine1: a.addressLine1,
        addressLine2: a.addressLine2,
        city: a.city,
        province: a.province,
        country: a.country,
        postalCode: a.postalCode,
        phone: a.phone,
        isDefault: a.isDefault,
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
      })),
      notes: customer.notes.map((n) => ({
        id: n.id,
        customerId: n.customerId,
        staffId: n.staffId,
        staffName: n.staff?.name ?? null,
        body: n.body,
        createdAt: n.createdAt.toISOString(),
      })),
      createdAt: customer.createdAt.toISOString(),
      updatedAt: customer.updatedAt.toISOString(),
    };
  });

export const createCustomer = requireCustomerDirectory
  .input(CreateCustomerInputSchema)
  .output(CustomerDetailSchema)
  .handler(async ({ input, context }) => {
    try {
      return await db.transaction(async (tx) => {
        const [insertedCustomer] = await tx
          .insert(customers)
          .values({
            firstName: input.firstName ?? null,
            lastName: input.lastName ?? null,
            email: input.email ? input.email.trim() : null,
            phone: input.phone ? input.phone.trim() : null,
            tags: input.tags ?? [],
          })
          .returning();

        let insertedAddress = null;
        if (input.address) {
          const [addr] = await tx
            .insert(customerAddresses)
            .values({
              customerId: insertedCustomer.id,
              firstName: input.address.firstName ?? input.firstName ?? null,
              lastName: input.address.lastName ?? input.lastName ?? null,
              company: input.address.company ?? null,
              addressLine1: input.address.addressLine1,
              addressLine2: input.address.addressLine2 ?? null,
              city: input.address.city,
              province: input.address.province ?? null,
              country: input.address.country,
              postalCode: input.address.postalCode ?? null,
              phone: input.address.phone ?? input.phone ?? null,
              isDefault: true,
            })
            .returning();
          insertedAddress = addr;
        }

        let insertedNote = null;
        if (input.note && input.note.trim()) {
          const [note] = await tx
            .insert(customerNotes)
            .values({
              customerId: insertedCustomer.id,
              staffId: context.user.id,
              body: input.note.trim(),
            })
            .returning();
          insertedNote = note;
        }

        const addresses = insertedAddress
          ? [
              {
                id: insertedAddress.id,
                customerId: insertedAddress.customerId,
                firstName: insertedAddress.firstName,
                lastName: insertedAddress.lastName,
                company: insertedAddress.company,
                addressLine1: insertedAddress.addressLine1,
                addressLine2: insertedAddress.addressLine2,
                city: insertedAddress.city,
                province: insertedAddress.province,
                country: insertedAddress.country,
                postalCode: insertedAddress.postalCode,
                phone: insertedAddress.phone,
                isDefault: insertedAddress.isDefault,
                createdAt: insertedAddress.createdAt.toISOString(),
                updatedAt: insertedAddress.updatedAt.toISOString(),
              },
            ]
          : [];

        const notes = insertedNote
          ? [
              {
                id: insertedNote.id,
                customerId: insertedNote.customerId,
                staffId: insertedNote.staffId,
                staffName: context.user.name,
                body: insertedNote.body,
                createdAt: insertedNote.createdAt.toISOString(),
              },
            ]
          : [];

        return {
          id: insertedCustomer.id,
          firstName: insertedCustomer.firstName,
          lastName: insertedCustomer.lastName,
          email: insertedCustomer.email,
          phone: insertedCustomer.phone,
          tags: insertedCustomer.tags,
          totalOrders: 0,
          totalSpent: "0.00",
          defaultAddress: addresses[0] ?? null,
          addresses,
          notes,
          createdAt: insertedCustomer.createdAt.toISOString(),
          updatedAt: insertedCustomer.updatedAt.toISOString(),
        };
      });
    } catch (error) {
      return handleDatabaseError(error);
    }
  });

export const updateCustomer = requireCustomerDirectory
  .input(UpdateCustomerInputSchema)
  .output(CustomerDetailSchema)
  .handler(async ({ input }) => {
    try {
      const existing = await db.query.customers.findFirst({
        where: (t, { eq: opEq }) => opEq(t.id, input.id),
      });

      if (!existing) {
        throw new ORPCError("NOT_FOUND", {
          message: "Customer not found",
        });
      }

      await db
        .update(customers)
        .set({
          firstName:
            input.firstName !== undefined
              ? input.firstName
              : existing.firstName,
          lastName:
            input.lastName !== undefined ? input.lastName : existing.lastName,
          email:
            input.email !== undefined
              ? input.email
                ? input.email.trim()
                : null
              : existing.email,
          phone:
            input.phone !== undefined
              ? input.phone
                ? input.phone.trim()
                : null
              : existing.phone,
          tags: input.tags !== undefined ? input.tags : existing.tags,
          updatedAt: new Date(),
        })
        .where(eq(customers.id, input.id));

      const updated = await db.query.customers.findFirst({
        where: (t, { eq: opEq }) => opEq(t.id, input.id),
        with: {
          addresses: {
            orderBy: [
              desc(customerAddresses.isDefault),
              desc(customerAddresses.createdAt),
            ],
          },
          notes: {
            orderBy: [desc(customerNotes.createdAt)],
            with: {
              staff: true,
            },
          },
        },
      });

      if (!updated) {
        throw new ORPCError("NOT_FOUND", {
          message: "Customer not found after update",
        });
      }

      const defaultAddr = updated.addresses.find((a) => a.isDefault) ?? null;

      return {
        id: updated.id,
        firstName: updated.firstName,
        lastName: updated.lastName,
        email: updated.email,
        phone: updated.phone,
        tags: updated.tags,
        totalOrders: 0,
        totalSpent: "0.00",
        defaultAddress: defaultAddr
          ? {
              id: defaultAddr.id,
              customerId: defaultAddr.customerId,
              firstName: defaultAddr.firstName,
              lastName: defaultAddr.lastName,
              company: defaultAddr.company,
              addressLine1: defaultAddr.addressLine1,
              addressLine2: defaultAddr.addressLine2,
              city: defaultAddr.city,
              province: defaultAddr.province,
              country: defaultAddr.country,
              postalCode: defaultAddr.postalCode,
              phone: defaultAddr.phone,
              isDefault: defaultAddr.isDefault,
              createdAt: defaultAddr.createdAt.toISOString(),
              updatedAt: defaultAddr.updatedAt.toISOString(),
            }
          : null,
        addresses: updated.addresses.map((a) => ({
          id: a.id,
          customerId: a.customerId,
          firstName: a.firstName,
          lastName: a.lastName,
          company: a.company,
          addressLine1: a.addressLine1,
          addressLine2: a.addressLine2,
          city: a.city,
          province: a.province,
          country: a.country,
          postalCode: a.postalCode,
          phone: a.phone,
          isDefault: a.isDefault,
          createdAt: a.createdAt.toISOString(),
          updatedAt: a.updatedAt.toISOString(),
        })),
        notes: updated.notes.map((n) => ({
          id: n.id,
          customerId: n.customerId,
          staffId: n.staffId,
          staffName: n.staff?.name ?? null,
          body: n.body,
          createdAt: n.createdAt.toISOString(),
        })),
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    } catch (error) {
      return handleDatabaseError(error);
    }
  });

export const addCustomerAddress = requireCustomerDirectory
  .input(AddCustomerAddressInputSchema)
  .output(CustomerAddressSchema)
  .handler(async ({ input }) => {
    const customer = await db.query.customers.findFirst({
      where: (t, { eq: opEq }) => opEq(t.id, input.customerId),
    });

    if (!customer) {
      throw new ORPCError("NOT_FOUND", {
        message: "Customer not found",
      });
    }

    return await db.transaction(async (tx) => {
      if (input.isDefault) {
        await tx
          .update(customerAddresses)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(
            and(
              eq(customerAddresses.customerId, input.customerId),
              eq(customerAddresses.isDefault, true),
            ),
          );
      }

      const [inserted] = await tx
        .insert(customerAddresses)
        .values({
          customerId: input.customerId,
          firstName: input.firstName ?? null,
          lastName: input.lastName ?? null,
          company: input.company ?? null,
          addressLine1: input.addressLine1,
          addressLine2: input.addressLine2 ?? null,
          city: input.city,
          province: input.province ?? null,
          country: input.country,
          postalCode: input.postalCode ?? null,
          phone: input.phone ?? null,
          isDefault: input.isDefault,
        })
        .returning();

      return {
        id: inserted.id,
        customerId: inserted.customerId,
        firstName: inserted.firstName,
        lastName: inserted.lastName,
        company: inserted.company,
        addressLine1: inserted.addressLine1,
        addressLine2: inserted.addressLine2,
        city: inserted.city,
        province: inserted.province,
        country: inserted.country,
        postalCode: inserted.postalCode,
        phone: inserted.phone,
        isDefault: inserted.isDefault,
        createdAt: inserted.createdAt.toISOString(),
        updatedAt: inserted.updatedAt.toISOString(),
      };
    });
  });

export const addCustomerNote = requireCustomerDirectory
  .input(AddCustomerNoteInputSchema)
  .output(CustomerNoteItemSchema)
  .handler(async ({ input, context }) => {
    const customer = await db.query.customers.findFirst({
      where: (t, { eq: opEq }) => opEq(t.id, input.customerId),
    });

    if (!customer) {
      throw new ORPCError("NOT_FOUND", {
        message: "Customer not found",
      });
    }

    const [inserted] = await db
      .insert(customerNotes)
      .values({
        customerId: input.customerId,
        staffId: context.user.id,
        body: input.body.trim(),
      })
      .returning();

    return {
      id: inserted.id,
      customerId: inserted.customerId,
      staffId: inserted.staffId,
      staffName: context.user.name,
      body: inserted.body,
      createdAt: inserted.createdAt.toISOString(),
    };
  });

export const customersRouter = {
  list: listCustomers,
  get: getCustomerDetail,
  create: createCustomer,
  update: updateCustomer,
  addAddress: addCustomerAddress,
  addNote: addCustomerNote,
};
