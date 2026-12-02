import "server-only";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db/client";
import { customerImportantDates, customers } from "@/db/schema";
import { localMonthDay, upcomingMonthDays } from "@/lib/segments/rules";
import { UserError } from "@/server/actions";

export const OCCASION_KINDS = [
  "birthday",
  "wedding_anniversary",
  "customer_anniversary",
  "first_purchase_anniversary",
  "membership_anniversary",
  "custom",
] as const;
export type OccasionKind = (typeof OCCASION_KINDS)[number];

export const OCCASION_LABELS: Record<OccasionKind, string> = {
  birthday: "Birthday",
  wedding_anniversary: "Wedding anniversary",
  customer_anniversary: "Customer anniversary",
  first_purchase_anniversary: "First-purchase anniversary",
  membership_anniversary: "Membership anniversary",
  custom: "Special date",
};

export const importantDateSchema = z.object({
  customerId: z.string().uuid(),
  kind: z.enum(OCCASION_KINDS).exclude(["birthday", "customer_anniversary", "first_purchase_anniversary"]),
  label: z.string().trim().max(80).optional().nullable(),
  month: z.coerce.number().int().min(1).max(12),
  day: z.coerce.number().int().min(1).max(31),
  year: z.coerce.number().int().min(1900).max(2100).optional().nullable(),
});

export type UpcomingOccasion = {
  customerId: string;
  customerName: string;
  phone: string | null;
  kind: OccasionKind;
  label: string;
  month: number;
  day: number;
  /** Days from today (0 = today) in the tenant timezone. */
  inDays: number;
  /** Years being celebrated, when the origin year is known. */
  years: number | null;
};

/**
 * Upcoming occasions within `days` (tenant timezone), derived from birthdays,
 * stored important dates, customer-since and first-purchase anniversaries.
 */
export async function listUpcomingOccasions(tx: Tx, timeZone: string, days: number, now = new Date()): Promise<UpcomingOccasion[]> {
  const window = upcomingMonthDays(now, timeZone, days);
  const today = localMonthDay(now, timeZone);
  const offset = new Map<string, number>();
  {
    const base = Date.UTC(today.year, today.month - 1, today.day);
    for (let i = 0; i < Math.max(1, days); i++) {
      const d = new Date(base + i * 86_400_000);
      const key = `${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
      if (!offset.has(key)) offset.set(key, i);
    }
    if (offset.has("2-28") && !offset.has("2-29")) offset.set("2-29", offset.get("2-28")!);
  }
  const pairs = sql.join(window.map((d) => sql`(${d.month}::int, ${d.day}::int)`), sql`, `);
  const active = eq(customers.lifecycle, "active");

  const birthdays = await tx
    .select({ id: customers.id, name: customers.fullName, phone: customers.phone, m: customers.birthMonth, d: customers.birthDay, y: customers.birthYear })
    .from(customers)
    .where(and(active, sql`(${customers.birthMonth}::int, ${customers.birthDay}::int) in (${pairs})`));
  const stored = await tx
    .select({ id: customers.id, name: customers.fullName, phone: customers.phone, kind: customerImportantDates.kind, label: customerImportantDates.label, m: customerImportantDates.month, d: customerImportantDates.day, y: customerImportantDates.year })
    .from(customerImportantDates)
    .innerJoin(customers, eq(customers.id, customerImportantDates.customerId))
    .where(and(active, sql`(${customerImportantDates.month}::int, ${customerImportantDates.day}::int) in (${pairs})`));
  const anniversaries = await tx
    .select({ id: customers.id, name: customers.fullName, phone: customers.phone, created: customers.createdAt, first: customers.firstPurchaseAt })
    .from(customers)
    .where(
      and(
        active,
        sql`((extract(month from ${customers.createdAt} at time zone ${timeZone})::int, extract(day from ${customers.createdAt} at time zone ${timeZone})::int) in (${pairs})
          or (${isNotNull(customers.firstPurchaseAt)} and (extract(month from ${customers.firstPurchaseAt} at time zone ${timeZone})::int, extract(day from ${customers.firstPurchaseAt} at time zone ${timeZone})::int) in (${pairs})))`,
      ),
    );

  const out: UpcomingOccasion[] = [];
  const push = (o: Omit<UpcomingOccasion, "inDays">) => {
    const inDays = offset.get(`${o.month}-${o.day}`);
    if (inDays === undefined) return;
    out.push({ ...o, inDays });
  };
  for (const b of birthdays) {
    push({ customerId: b.id, customerName: b.name, phone: b.phone, kind: "birthday", label: "Birthday", month: b.m!, day: b.d!, years: b.y ? today.year - b.y : null });
  }
  for (const s of stored) {
    push({ customerId: s.id, customerName: s.name, phone: s.phone, kind: s.kind, label: s.label || OCCASION_LABELS[s.kind], month: s.m, day: s.d, years: s.y ? today.year - s.y : null });
  }
  for (const a of anniversaries) {
    for (const [kind, date] of [["customer_anniversary", a.created], ["first_purchase_anniversary", a.first]] as const) {
      if (!date) continue;
      const md = localMonthDay(date, timeZone);
      const years = today.year - md.year;
      if (years < 1) continue; // anniversaries start after one full year
      push({ customerId: a.id, customerName: a.name, phone: a.phone, kind, label: OCCASION_LABELS[kind], month: md.month, day: md.day, years });
    }
  }
  return out.sort((x, y) => x.inDays - y.inDays || x.customerName.localeCompare(y.customerName));
}

export async function addImportantDate(tx: Tx, tenantId: string, input: z.input<typeof importantDateSchema>): Promise<void> {
  const data = importantDateSchema.parse(input);
  const maxDay = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][data.month - 1];
  if (data.day > maxDay) throw new UserError("That day doesn't exist in this month.");
  await tx.insert(customerImportantDates).values({ tenantId, ...data, label: data.label ?? null, year: data.year ?? null });
}

export async function removeImportantDate(tx: Tx, id: string): Promise<void> {
  await tx.delete(customerImportantDates).where(eq(customerImportantDates.id, id));
}
