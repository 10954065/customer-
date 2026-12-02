import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { customers, transactions } from "@/db/schema";
import { averagePurchaseGap, classifyHealth, type RetentionRules } from "@/lib/retention/health";
import { emitEvent } from "@/server/events/outbox";

const DAY = 86_400_000;
const PURCHASE_KINDS = ["purchase", "service", "booking"] as const;

/**
 * Recompute a customer's purchase aggregates from REAL transactions and
 * re-classify health. Emits customer.status_changed when the effective
 * status changes. Manual overrides (health_override) are never overwritten.
 */
export async function recomputeCustomer(
  tx: Tx,
  tenantId: string,
  customerId: string,
  rules: RetentionRules,
  now = new Date(),
): Promise<void> {
  const [cust] = await tx.select().from(customers).where(eq(customers.id, customerId)).limit(1);
  if (!cust || cust.lifecycle !== "active") return;

  const rows = await tx
    .select({ amount: transactions.amount, kind: transactions.kind, occurredAt: transactions.occurredAt })
    .from(transactions)
    .where(eq(transactions.customerId, customerId))
    .orderBy(asc(transactions.occurredAt));

  const purchases = rows.filter((r) => (PURCHASE_KINDS as readonly string[]).includes(r.kind));
  const refunds = rows.filter((r) => r.kind === "refund");
  const totalValue =
    purchases.reduce((s, r) => s + Number(r.amount), 0) - refunds.reduce((s, r) => s + Number(r.amount), 0);
  const dates = purchases.map((p) => p.occurredAt);
  const last = dates.at(-1) ?? null;
  const prev = dates.at(-2) ?? null;
  const previousGapDays = last && prev ? Math.floor((last.getTime() - prev.getTime()) / DAY) : null;

  const health = classifyHealth(
    {
      createdAt: cust.createdAt,
      totalPurchases: purchases.length,
      totalValue,
      lastPurchaseAt: last,
      lastInteractionAt: cust.lastInteractionAt,
      previousGapDays,
    },
    rules,
    now,
  );

  const frequency = averagePurchaseGap(dates);
  await tx
    .update(customers)
    .set({
      totalPurchases: purchases.length,
      totalValue: totalValue.toFixed(2),
      firstPurchaseAt: dates[0] ?? null,
      lastPurchaseAt: last,
      purchaseFrequencyDays: frequency === null ? null : frequency.toFixed(2),
      health: health.status,
      healthReason: health.reason,
      healthUpdatedAt: now,
    })
    .where(eq(customers.id, customerId));

  if (cust.health !== health.status && cust.healthOverride === null) {
    await emitEvent(tx, {
      tenantId,
      type: "customer.status_changed",
      customerId,
      payload: { from: cust.health, to: health.status, reason: health.reason },
    });
  }
}

/** Re-classify health for all active customers (nightly job). Returns number processed. */
export async function recomputeAllHealth(tx: Tx, tenantId: string, rules: RetentionRules, now = new Date()): Promise<number> {
  const ids = await tx
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.lifecycle, "active"), isNull(customers.mergedIntoId)));
  for (const { id } of ids) {
    await recomputeCustomer(tx, tenantId, id, rules, now);
  }
  return ids.length;
}

export async function recomputeMany(tx: Tx, tenantId: string, customerIds: string[], rules: RetentionRules): Promise<void> {
  if (customerIds.length === 0) return;
  const existing = await tx.select({ id: customers.id }).from(customers).where(inArray(customers.id, customerIds));
  for (const { id } of existing) await recomputeCustomer(tx, tenantId, id, rules);
}
