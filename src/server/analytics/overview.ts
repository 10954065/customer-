import "server-only";
import { and, count, eq, gte, inArray, isNotNull, lt, sql, sum } from "drizzle-orm";
import type { Tx } from "@/db/client";
import {
  customers,
  followUpTasks,
  integrations,
  tenantMemberships,
  transactions,
  workflows,
} from "@/db/schema";
import { upcomingMonthDays } from "@/lib/segments/rules";

const DAY = 86_400_000;

export type OverviewStats = {
  totalCustomers: number;
  newCustomers30d: number;
  byHealth: Record<string, number>;
  repeatCustomers: number;
  purchases30d: { count: number; value: number };
  openTasks: number;
  overdueTasks: number;
  birthdaysNext7d: number;
};

/** Overview KPIs computed from recorded data only (no sample numbers). */
export async function getOverviewStats(tx: Tx, timeZone: string, now = new Date()): Promise<OverviewStats> {
  const active = eq(customers.lifecycle, "active");
  const since30 = new Date(now.getTime() - 30 * DAY);
  const healthExpr = sql<string>`coalesce(${customers.healthOverride}, ${customers.health})`;

  const [total] = await tx.select({ n: count() }).from(customers).where(active);
  const [fresh] = await tx.select({ n: count() }).from(customers).where(and(active, gte(customers.createdAt, since30)));
  const healthRows = await tx.select({ health: healthExpr, n: count() }).from(customers).where(active).groupBy(healthExpr);
  const [repeat] = await tx.select({ n: count() }).from(customers).where(and(active, sql`${customers.totalPurchases} > 1`));
  const [purchases] = await tx
    .select({ n: count(), value: sum(transactions.amount) })
    .from(transactions)
    .where(and(gte(transactions.occurredAt, since30), inArray(transactions.kind, ["purchase", "service", "booking"])));
  const openStatuses = inArray(followUpTasks.status, ["open", "in_progress"]);
  const [openTasks] = await tx.select({ n: count() }).from(followUpTasks).where(openStatuses);
  const [overdue] = await tx
    .select({ n: count() })
    .from(followUpTasks)
    .where(and(openStatuses, isNotNull(followUpTasks.dueAt), lt(followUpTasks.dueAt, now)));

  const window = upcomingMonthDays(now, timeZone, 7);
  const pairs = sql.join(
    window.map((d) => sql`(${d.month}::smallint, ${d.day}::smallint)`),
    sql`, `,
  );
  const [birthdays] = await tx
    .select({ n: count() })
    .from(customers)
    .where(and(active, sql`(${customers.birthMonth}, ${customers.birthDay}) in (${pairs})`));

  return {
    totalCustomers: total.n,
    newCustomers30d: fresh.n,
    byHealth: Object.fromEntries(healthRows.map((r) => [r.health, r.n])),
    repeatCustomers: repeat.n,
    purchases30d: { count: purchases.n, value: Number(purchases.value ?? 0) },
    openTasks: openTasks.n,
    overdueTasks: overdue.n,
    birthdaysNext7d: birthdays.n,
  };
}

export type SetupChecklist = {
  hasCustomers: boolean;
  hasSmsProvider: boolean;
  hasActiveAutomation: boolean;
  hasTeam: boolean;
  hasTransactions: boolean;
};

export async function getSetupChecklist(tx: Tx, tenantId: string): Promise<SetupChecklist> {
  const [c] = await tx.select({ n: count() }).from(customers);
  const [i] = await tx.select({ n: count() }).from(integrations).where(eq(integrations.isActive, true));
  const [w] = await tx.select({ n: count() }).from(workflows).where(eq(workflows.status, "active"));
  const [t] = await tx.select({ n: count() }).from(transactions);
  // Memberships are not under RLS; filter explicitly by tenant.
  const [m] = await tx
    .select({ n: count() })
    .from(tenantMemberships)
    .where(and(eq(tenantMemberships.tenantId, tenantId), eq(tenantMemberships.status, "active")));
  return {
    hasCustomers: c.n > 0,
    hasSmsProvider: i.n > 0,
    hasActiveAutomation: w.n > 0,
    hasTeam: m.n > 1,
    hasTransactions: t.n > 0,
  };
}
