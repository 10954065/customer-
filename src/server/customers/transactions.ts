import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db/client";
import { customerEvents, customers, transactionItems, transactions } from "@/db/schema";
import { UserError } from "@/server/actions";
import { emitEvent } from "@/server/events/outbox";
import { getTenantConfig } from "@/server/settings/tenant-settings";
import { recomputeCustomer } from "./aggregates";
import type { Actor } from "./service";

export const transactionInputSchema = z.object({
  customerId: z.string().uuid(),
  kind: z.enum(["purchase", "service", "booking", "refund"]).default("purchase"),
  amount: z.coerce.number().min(0, "Amount cannot be negative").max(1_000_000_000),
  occurredAt: z.coerce.date().refine((d) => d.getTime() <= Date.now() + 86_400_000, "Date cannot be in the future"),
  locationId: z.string().uuid().optional().nullable(),
  reference: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  items: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(200),
        quantity: z.coerce.number().positive().max(100000).default(1),
        unitPrice: z.coerce.number().min(0),
        productId: z.string().uuid().optional().nullable(),
      }),
    )
    .max(100)
    .default([]),
  /** Idempotency key for imports/integrations. */
  externalId: z.string().trim().max(120).optional().nullable(),
  source: z.string().trim().max(40).default("manual"),
});

export type TransactionInput = z.input<typeof transactionInputSchema>;

/**
 * Record a real business transaction. Transactions — not messages — are
 * the only source of purchase and lifetime-value metrics.
 */
export async function recordTransaction(tx: Tx, actor: Actor, input: TransactionInput): Promise<{ id: string; duplicate: boolean }> {
  const data = transactionInputSchema.parse(input);
  const config = await getTenantConfig(tx);
  const [cust] = await tx
    .select({ id: customers.id, lifecycle: customers.lifecycle })
    .from(customers)
    .where(eq(customers.id, data.customerId))
    .limit(1);
  if (!cust || cust.lifecycle !== "active") throw new UserError("Customer not found.");

  if (data.items.length > 0) {
    const itemsTotal = data.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
    if (Math.abs(itemsTotal - data.amount) > 0.01) {
      throw new UserError(`Line items add up to ${itemsTotal.toFixed(2)}, which doesn't match the amount ${data.amount.toFixed(2)}.`);
    }
  }

  if (data.externalId) {
    const [existing] = await tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(and(eq(transactions.source, data.source), eq(transactions.externalId, data.externalId)))
      .limit(1);
    if (existing) return { id: existing.id, duplicate: true };
  }

  const [row] = await tx
    .insert(transactions)
    .values({
      tenantId: actor.tenantId,
      customerId: data.customerId,
      kind: data.kind,
      amount: data.amount.toFixed(2),
      currency: config.currency,
      occurredAt: data.occurredAt,
      locationId: data.locationId ?? null,
      reference: data.reference ?? null,
      notes: data.notes ?? null,
      source: data.source,
      externalId: data.externalId ?? null,
      recordedByUserId: actor.userId,
    })
    .returning({ id: transactions.id });

  if (data.items.length > 0) {
    await tx.insert(transactionItems).values(
      data.items.map((i) => ({
        tenantId: actor.tenantId,
        transactionId: row.id,
        productId: i.productId ?? null,
        description: i.description,
        quantity: String(i.quantity),
        unitPrice: i.unitPrice.toFixed(2),
      })),
    );
  }

  const label = { purchase: "Purchase", service: "Service", booking: "Booking", refund: "Refund" }[data.kind];
  await tx.insert(customerEvents).values({
    tenantId: actor.tenantId,
    customerId: data.customerId,
    kind: data.kind === "refund" ? "refund" : "purchase",
    summary: `${label} recorded: ${config.currency} ${data.amount.toFixed(2)}`,
    data: { transactionId: row.id, amount: data.amount },
    countsAsInteraction: true,
    actorUserId: actor.userId,
    occurredAt: data.occurredAt,
  });

  await recomputeCustomer(tx, actor.tenantId, data.customerId, config.retention);
  if (data.kind !== "refund") {
    await emitEvent(tx, {
      tenantId: actor.tenantId,
      type: "purchase.recorded",
      customerId: data.customerId,
      payload: { transactionId: row.id, amount: data.amount, kind: data.kind },
    });
  }
  return { id: row.id, duplicate: false };
}

export async function listCustomerTransactions(tx: Tx, customerId: string, limit = 50) {
  return tx
    .select()
    .from(transactions)
    .where(eq(transactions.customerId, customerId))
    .orderBy(desc(transactions.occurredAt))
    .limit(limit);
}
