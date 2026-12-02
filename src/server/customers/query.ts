import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import type { Tx } from "@/db/client";
import {
  customerEvents,
  customerImportantDates,
  customerNotes,
  customerTags,
  customFieldDefinitions,
  customers,
  segmentMemberships,
  tags,
  user,
} from "@/db/schema";
import { isHealthStatus } from "@/lib/health";

export const CUSTOMER_SORTS = {
  newest: desc(customers.createdAt),
  oldest: asc(customers.createdAt),
  name: asc(customers.fullName),
  value: desc(customers.totalValue),
  last_purchase: sql`${customers.lastPurchaseAt} desc nulls last`,
} as const;

export type CustomerSort = keyof typeof CUSTOMER_SORTS;

export type CustomerListFilters = {
  q?: string;
  health?: string;
  tagId?: string;
  segmentId?: string;
  assignedToUserId?: string;
  /** Restrict to customers assigned to this user (staff without read_all). */
  restrictToUserId?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function listCustomers(tx: Tx, f: CustomerListFilters) {
  const pageSize = Math.min(Math.max(f.pageSize ?? 25, 10), 100);
  const page = Math.max(f.page ?? 1, 1);
  const conds: SQL[] = [eq(customers.lifecycle, "active")];

  if (f.q && f.q.trim()) {
    const q = `%${escapeLike(f.q.trim().toLowerCase())}%`;
    const digits = f.q.replace(/\D/g, "");
    const parts: SQL[] = [ilike(customers.fullName, q), ilike(customers.email, q)];
    if (digits.length >= 4) parts.push(ilike(customers.phone, `%${digits}%`));
    conds.push(or(...parts)!);
  }
  if (f.health && isHealthStatus(f.health)) {
    conds.push(sql`coalesce(${customers.healthOverride}, ${customers.health}) = ${f.health}`);
  }
  if (f.tagId) {
    conds.push(inArray(customers.id, tx.select({ id: customerTags.customerId }).from(customerTags).where(eq(customerTags.tagId, f.tagId))));
  }
  if (f.segmentId) {
    conds.push(
      inArray(
        customers.id,
        tx.select({ id: segmentMemberships.customerId }).from(segmentMemberships).where(eq(segmentMemberships.segmentId, f.segmentId)),
      ),
    );
  }
  if (f.assignedToUserId) conds.push(eq(customers.assignedToUserId, f.assignedToUserId));
  if (f.restrictToUserId) conds.push(eq(customers.assignedToUserId, f.restrictToUserId));

  const where = and(...conds);
  const order = CUSTOMER_SORTS[(f.sort as CustomerSort) in CUSTOMER_SORTS ? (f.sort as CustomerSort) : "newest"];
  const [{ total }] = await tx.select({ total: count() }).from(customers).where(where);
  const rows = await tx
    .select({
      id: customers.id,
      fullName: customers.fullName,
      phone: customers.phone,
      email: customers.email,
      health: sql<string>`coalesce(${customers.healthOverride}, ${customers.health})`,
      totalPurchases: customers.totalPurchases,
      totalValue: customers.totalValue,
      lastPurchaseAt: customers.lastPurchaseAt,
      createdAt: customers.createdAt,
      smsMarketingConsent: customers.smsMarketingConsent,
    })
    .from(customers)
    .where(where)
    .orderBy(order, desc(customers.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const ids = rows.map((r) => r.id);
  const tagRows = ids.length
    ? await tx
        .select({ customerId: customerTags.customerId, name: tags.name, color: tags.color })
        .from(customerTags)
        .innerJoin(tags, eq(tags.id, customerTags.tagId))
        .where(inArray(customerTags.customerId, ids))
    : [];
  const tagMap = new Map<string, { name: string; color: string }[]>();
  for (const t of tagRows) tagMap.set(t.customerId, [...(tagMap.get(t.customerId) ?? []), { name: t.name, color: t.color }]);

  return {
    rows: rows.map((r) => ({ ...r, tags: tagMap.get(r.id) ?? [] })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getCustomerProfile(tx: Tx, customerId: string, tenantId: string) {
  const [cust] = await tx.select().from(customers).where(eq(customers.id, customerId)).limit(1);
  if (!cust) return null;
  const [tagRows, notes, timeline, dates, fieldDefs] = [
    await tx
      .select({ id: tags.id, name: tags.name, color: tags.color })
      .from(customerTags)
      .innerJoin(tags, eq(tags.id, customerTags.tagId))
      .where(eq(customerTags.customerId, customerId)),
    await tx.select().from(customerNotes).where(eq(customerNotes.customerId, customerId)).orderBy(desc(customerNotes.createdAt)).limit(50),
    await tx.select().from(customerEvents).where(eq(customerEvents.customerId, customerId)).orderBy(desc(customerEvents.occurredAt)).limit(100),
    await tx.select().from(customerImportantDates).where(eq(customerImportantDates.customerId, customerId)),
    await tx
      .select()
      .from(customFieldDefinitions)
      .where(eq(customFieldDefinitions.archived, false))
      .orderBy(asc(customFieldDefinitions.sortOrder)),
  ];
  const assignee = cust.assignedToUserId
    ? (await tx.select({ id: user.id, name: user.name }).from(user).where(eq(user.id, cust.assignedToUserId)).limit(1))[0] ?? null
    : null;
  void tenantId;
  return { customer: cust, tags: tagRows, notes, timeline, importantDates: dates, fieldDefs, assignee };
}

export async function listTags(tx: Tx) {
  const rows = await tx
    .select({ id: tags.id, name: tags.name, color: tags.color, n: count(customerTags.customerId) })
    .from(tags)
    .leftJoin(customerTags, eq(customerTags.tagId, tags.id))
    .groupBy(tags.id)
    .orderBy(asc(tags.name));
  return rows;
}

export async function listCustomFields(tx: Tx) {
  return tx
    .select()
    .from(customFieldDefinitions)
    .where(eq(customFieldDefinitions.archived, false))
    .orderBy(asc(customFieldDefinitions.sortOrder));
}
