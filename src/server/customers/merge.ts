import "server-only";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import type { Tx } from "@/db/client";
import {
  appointments,
  campaignRecipients,
  complaints,
  consentRecords,
  customerAddresses,
  customerEvents,
  customerImportantDates,
  customerNotes,
  customers,
  customerTags,
  feedbackRequests,
  feedbackResponses,
  followUpTasks,
  loyaltyTransactions,
  messages,
  segmentMemberships,
  transactions,
  workflowExecutions,
} from "@/db/schema";
import { UserError } from "@/server/actions";
import { recordAudit } from "@/server/audit";
import { getTenantConfig } from "@/server/settings/tenant-settings";
import { recomputeCustomer } from "./aggregates";
import type { Actor } from "./service";

export type DuplicateGroup = { matchOn: "phone" | "email"; value: string; customers: { id: string; fullName: string; createdAt: Date; totalPurchases: number }[] };

/** Groups of active customers sharing a phone number or email. */
export async function findDuplicateGroups(tx: Tx, limit = 50): Promise<DuplicateGroup[]> {
  const byPhone = await tx.execute<{ value: string; ids: string[] }>(sql`
    select phone as value, array_agg(id order by created_at) as ids from ${customers}
    where lifecycle = 'active' and phone is not null
    group by phone having count(*) > 1 limit ${limit}`);
  const byEmail = await tx.execute<{ value: string; ids: string[] }>(sql`
    select lower(email) as value, array_agg(id order by created_at) as ids from ${customers}
    where lifecycle = 'active' and email is not null
    group by lower(email) having count(*) > 1 limit ${limit}`);
  const groups: DuplicateGroup[] = [];
  const rows = [
    ...byPhone.rows.map((r) => ({ ...r, matchOn: "phone" as const })),
    ...byEmail.rows.map((r) => ({ ...r, matchOn: "email" as const })),
  ];
  for (const r of rows) {
    const list = await tx
      .select({ id: customers.id, fullName: customers.fullName, createdAt: customers.createdAt, totalPurchases: customers.totalPurchases })
      .from(customers)
      .where(inArray(customers.id, r.ids));
    groups.push({ matchOn: r.matchOn, value: r.value, customers: list });
  }
  return groups;
}

/**
 * Merge `secondaryId` into `primaryId`. All activity (transactions, messages,
 * tasks, notes, appointments, loyalty, feedback…) moves to the primary record;
 * blank primary fields are filled from the secondary; the secondary is kept as
 * a "merged" tombstone for audit purposes.
 */
export async function mergeCustomers(tx: Tx, actor: Actor, primaryId: string, secondaryId: string): Promise<void> {
  if (primaryId === secondaryId) throw new UserError("Choose two different customers.");
  const [primary] = await tx.select().from(customers).where(eq(customers.id, primaryId));
  const [secondary] = await tx.select().from(customers).where(eq(customers.id, secondaryId));
  if (!primary || !secondary || primary.lifecycle !== "active" || secondary.lifecycle !== "active") {
    throw new UserError("Both customers must exist and be active.");
  }

  const move = { customerId: primaryId };
  const bySecondary = <T extends { customerId: unknown }>(t: T) => eq(t.customerId as never, secondaryId);
  await tx.update(transactions).set(move).where(bySecondary(transactions));
  await tx.update(customerEvents).set(move).where(bySecondary(customerEvents));
  await tx.update(customerNotes).set(move).where(bySecondary(customerNotes));
  await tx.update(customerImportantDates).set(move).where(bySecondary(customerImportantDates));
  await tx.update(customerAddresses).set(move).where(bySecondary(customerAddresses));
  await tx.update(appointments).set(move).where(bySecondary(appointments));
  await tx.update(followUpTasks).set(move).where(bySecondary(followUpTasks));
  await tx.update(messages).set(move).where(bySecondary(messages));
  await tx.update(loyaltyTransactions).set(move).where(bySecondary(loyaltyTransactions));
  await tx.update(feedbackRequests).set(move).where(bySecondary(feedbackRequests));
  await tx.update(feedbackResponses).set(move).where(bySecondary(feedbackResponses));
  await tx.update(complaints).set(move).where(bySecondary(complaints));
  await tx.update(consentRecords).set(move).where(bySecondary(consentRecords));
  await tx.update(workflowExecutions).set(move).where(bySecondary(workflowExecutions));

  // Unique-constrained links: copy what doesn't conflict, then drop the rest.
  await tx.execute(sql`
    insert into ${customerTags} (tenant_id, customer_id, tag_id, created_at)
    select tenant_id, ${primaryId}, tag_id, created_at from ${customerTags} where customer_id = ${secondaryId}
    on conflict do nothing`);
  await tx.delete(customerTags).where(eq(customerTags.customerId, secondaryId));
  await tx.execute(sql`
    update ${campaignRecipients} set customer_id = ${primaryId}
    where customer_id = ${secondaryId}
      and campaign_id not in (select campaign_id from ${campaignRecipients} where customer_id = ${primaryId})`);
  await tx.delete(campaignRecipients).where(eq(campaignRecipients.customerId, secondaryId));
  await tx.delete(segmentMemberships).where(eq(segmentMemberships.customerId, secondaryId));

  // Fill gaps on the primary without overwriting existing values.
  await tx
    .update(customers)
    .set({
      firstName: primary.firstName ?? secondary.firstName,
      lastName: primary.lastName ?? secondary.lastName,
      phone: primary.phone ?? secondary.phone,
      email: primary.email ?? secondary.email,
      country: primary.country ?? secondary.country,
      birthMonth: primary.birthMonth ?? secondary.birthMonth,
      birthDay: primary.birthDay ?? secondary.birthDay,
      birthYear: primary.birthYear ?? secondary.birthYear,
      category: primary.category ?? secondary.category,
      source: primary.source ?? secondary.source,
      assignedToUserId: primary.assignedToUserId ?? secondary.assignedToUserId,
      customFields: { ...secondary.customFields, ...primary.customFields },
      lastInteractionAt:
        primary.lastInteractionAt && secondary.lastInteractionAt
          ? new Date(Math.max(primary.lastInteractionAt.getTime(), secondary.lastInteractionAt.getTime()))
          : (primary.lastInteractionAt ?? secondary.lastInteractionAt),
      loyaltyPoints: sql`(select coalesce(sum(points), 0) from ${loyaltyTransactions} where customer_id = ${primaryId})`,
    })
    .where(eq(customers.id, primaryId));

  await tx
    .update(customers)
    .set({ lifecycle: "merged", mergedIntoId: primaryId })
    .where(and(eq(customers.id, secondaryId), ne(customers.id, primaryId)));

  await tx.insert(customerEvents).values({
    tenantId: actor.tenantId,
    customerId: primaryId,
    kind: "merged",
    summary: `Merged duplicate record "${secondary.fullName}" into this customer`,
    data: { mergedCustomerId: secondaryId },
    actorUserId: actor.userId,
  });
  await recordAudit(tx, {
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: "customer.merged",
    entityType: "customer",
    entityId: primaryId,
    metadata: { mergedCustomerId: secondaryId },
  });
  const config = await getTenantConfig(tx);
  await recomputeCustomer(tx, actor.tenantId, primaryId, config.retention);
}
