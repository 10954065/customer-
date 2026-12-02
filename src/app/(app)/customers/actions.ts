"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  customerInputSchema,
  interactionSchema,
  noteSchema,
  type CustomerInput,
} from "@/lib/validation/customer";
import { HEALTH_STATUSES } from "@/lib/health";
import { runAction, type ActionResult } from "@/server/actions";
import { authorize, tenantTx } from "@/server/tenancy/context";
import {
  addNote,
  archiveCustomer,
  createCustomer,
  DuplicateCustomerError,
  logInteraction,
  setHealthOverride,
  updateCustomer,
} from "@/server/customers/service";
import { recordTransaction, type TransactionInput } from "@/server/customers/transactions";
import { assertCustomerVisible } from "@/server/customers/access";

export type CreateCustomerResult = ActionResult<{ id: string }> & { duplicateOf?: { id: string; name: string } };

export async function createCustomerAction(input: CustomerInput): Promise<CreateCustomerResult> {
  try {
    const ctx = await authorize("customers.write");
    const data = customerInputSchema.parse(input);
    const res = await tenantTx(ctx, (tx) => createCustomer(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, data));
    revalidatePath("/customers");
    return { ok: true, data: res, message: "Customer added." };
  } catch (error) {
    if (error instanceof DuplicateCustomerError) {
      return { ok: false, error: error.message, duplicateOf: { id: error.existingId, name: error.existingName } };
    }
    return runAction("customers.create", async () => {
      throw error;
    });
  }
}

export async function updateCustomerAction(customerId: string, input: CustomerInput): Promise<CreateCustomerResult> {
  try {
    const ctx = await authorize("customers.write");
    const id = z.string().uuid().parse(customerId);
    const data = customerInputSchema.parse(input);
    await tenantTx(ctx, async (tx) => {
      await assertCustomerVisible(tx, ctx, id);
      await updateCustomer(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, id, data);
    });
    revalidatePath(`/customers/${id}`);
    return { ok: true, data: { id }, message: "Customer updated." };
  } catch (error) {
    if (error instanceof DuplicateCustomerError) {
      return { ok: false, error: error.message, duplicateOf: { id: error.existingId, name: error.existingName } };
    }
    return runAction("customers.update", async () => {
      throw error;
    });
  }
}

export async function archiveCustomerAction(customerId: string): Promise<ActionResult> {
  return runAction("customers.archive", async () => {
    const ctx = await authorize("customers.delete");
    const id = z.string().uuid().parse(customerId);
    await tenantTx(ctx, (tx) => archiveCustomer(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, id));
    revalidatePath("/customers");
    return undefined;
  }, "Customer archived.");
}

export async function addNoteAction(input: z.input<typeof noteSchema>): Promise<ActionResult> {
  return runAction("customers.note", async () => {
    const ctx = await authorize("customers.write");
    const data = noteSchema.parse(input);
    await tenantTx(ctx, async (tx) => {
      await assertCustomerVisible(tx, ctx, data.customerId);
      await addNote(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, data.customerId, data.body);
    });
    revalidatePath(`/customers/${data.customerId}`);
    return undefined;
  }, "Note added.");
}

export async function logInteractionAction(input: z.input<typeof interactionSchema>): Promise<ActionResult> {
  return runAction("customers.interaction", async () => {
    const ctx = await authorize("customers.write");
    const data = interactionSchema.parse(input);
    await tenantTx(ctx, async (tx) => {
      await assertCustomerVisible(tx, ctx, data.customerId);
      await logInteraction(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, data);
    });
    revalidatePath(`/customers/${data.customerId}`);
    return undefined;
  }, "Interaction logged.");
}

export async function recordTransactionAction(input: TransactionInput): Promise<ActionResult<{ id: string }>> {
  return runAction("customers.transaction", async () => {
    const ctx = await authorize("transactions.write");
    const customerId = z.string().uuid().parse(input.customerId);
    const res = await tenantTx(ctx, async (tx) => {
      await assertCustomerVisible(tx, ctx, customerId);
      return recordTransaction(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, input);
    });
    revalidatePath(`/customers/${customerId}`);
    return { id: res.id };
  }, "Transaction recorded.");
}

export async function setHealthOverrideAction(customerId: string, status: string | null): Promise<ActionResult> {
  return runAction("customers.healthOverride", async () => {
    const ctx = await authorize("customers.write");
    const id = z.string().uuid().parse(customerId);
    const value = status === null ? null : z.enum(HEALTH_STATUSES).parse(status);
    await tenantTx(ctx, async (tx) => {
      await assertCustomerVisible(tx, ctx, id);
      await setHealthOverride(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, id, value);
    });
    revalidatePath(`/customers/${id}`);
    return undefined;
  }, "Status updated.");
}

export async function mergeCustomersAction(primaryId: string, secondaryId: string): Promise<ActionResult> {
  return runAction("customers.merge", async () => {
    const ctx = await authorize("customers.merge");
    const [p, s] = [z.string().uuid().parse(primaryId), z.string().uuid().parse(secondaryId)];
    const { mergeCustomers } = await import("@/server/customers/merge");
    await tenantTx(ctx, (tx) => mergeCustomers(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, p, s));
    revalidatePath("/customers");
    return undefined;
  }, "Customers merged.");
}

export async function searchCustomersAction(q: string): Promise<ActionResult<{ id: string; fullName: string; phone: string | null }[]>> {
  return runAction("customers.search", async () => {
    const ctx = await authorize("customers.read");
    const term = z.string().trim().max(100).parse(q);
    const { listCustomers } = await import("@/server/customers/query");
    const { canSeeAllCustomers } = await import("@/server/tenancy/context");
    const res = await tenantTx(ctx, (tx) =>
      listCustomers(tx, { q: term, pageSize: 10, sort: "name", restrictToUserId: canSeeAllCustomers(ctx) ? undefined : ctx.user.id }),
    );
    return res.rows.map((r) => ({ id: r.id, fullName: r.fullName, phone: r.phone }));
  });
}

export async function addImportantDateAction(input: {
  customerId: string;
  kind: string;
  label?: string | null;
  month: number;
  day: number;
  year?: number | null;
}): Promise<ActionResult> {
  return runAction("customers.importantDate", async () => {
    const ctx = await authorize("customers.write");
    const { addImportantDate, importantDateSchema } = await import("@/server/occasions/service");
    const data = importantDateSchema.parse(input);
    await tenantTx(ctx, async (tx) => {
      await assertCustomerVisible(tx, ctx, data.customerId);
      await addImportantDate(tx, ctx.tenantId, data);
    });
    revalidatePath(`/customers/${data.customerId}`);
    return undefined;
  }, "Date added.");
}
