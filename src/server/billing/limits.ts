import "server-only";
import { and, count, eq, gte, inArray } from "drizzle-orm";
import type { Tx } from "@/db/client";
import {
  campaigns,
  customers,
  subscriptionPlans,
  subscriptions,
  tenantMemberships,
  workflows,
  type AiAllowance,
  type PlanLimits,
} from "@/db/schema";
import { UserError } from "@/server/actions";

export type EffectivePlan = {
  planCode: string;
  planName: string;
  status: string;
  currentPeriodEnd: Date;
  limits: PlanLimits;
  ai: AiAllowance;
};

/** Plan limits with Super Admin overrides applied. */
export async function getEffectivePlan(tx: Tx): Promise<EffectivePlan | null> {
  const [row] = await tx
    .select({ sub: subscriptions, plan: subscriptionPlans })
    .from(subscriptions)
    .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, subscriptions.planId))
    .limit(1);
  if (!row) return null;
  return {
    planCode: row.plan.code,
    planName: row.plan.name,
    status: row.sub.status,
    currentPeriodEnd: row.sub.currentPeriodEnd,
    limits: { ...row.plan.limits, ...(row.sub.limitOverrides ?? {}) },
    ai: { ...row.plan.aiAllowance, ...(row.sub.aiAllowanceOverrides ?? {}) },
  };
}

export function isSubscriptionUsable(plan: EffectivePlan | null, now = new Date()): boolean {
  if (!plan) return false;
  if (plan.status === "active") return true;
  if (plan.status === "trialing") return plan.currentPeriodEnd > now;
  if (plan.status === "past_due") return true; // grace period: admin follows up
  return false;
}

export type LimitKey = "customers" | "staff" | "automations" | "campaigns";

const LIMIT_LABELS: Record<LimitKey, string> = {
  customers: "customers",
  staff: "team members",
  automations: "active automations",
  campaigns: "campaigns this month",
};

async function currentUsage(tx: Tx, tenantId: string, key: LimitKey): Promise<number> {
  switch (key) {
    case "customers": {
      const [r] = await tx.select({ n: count() }).from(customers).where(eq(customers.lifecycle, "active"));
      return r.n;
    }
    case "staff": {
      const [r] = await tx
        .select({ n: count() })
        .from(tenantMemberships)
        .where(and(eq(tenantMemberships.tenantId, tenantId), eq(tenantMemberships.status, "active")));
      return r.n;
    }
    case "automations": {
      const [r] = await tx.select({ n: count() }).from(workflows).where(eq(workflows.status, "active"));
      return r.n;
    }
    case "campaigns": {
      const start = new Date();
      start.setUTCDate(1);
      start.setUTCHours(0, 0, 0, 0);
      const [r] = await tx
        .select({ n: count() })
        .from(campaigns)
        .where(
          and(gte(campaigns.approvedAt, start), inArray(campaigns.status, ["approved", "scheduled", "sending", "completed"])),
        );
      return r.n;
    }
  }
}

function limitFor(limits: PlanLimits, key: LimitKey): number | null {
  switch (key) {
    case "customers":
      return limits.maxCustomers;
    case "staff":
      return limits.maxStaff;
    case "automations":
      return limits.maxActiveAutomations;
    case "campaigns":
      return limits.maxCampaignsPerMonth;
  }
}

/** Throws a clear UserError when the tenant's plan does not allow `adding` more of `key`. */
export async function assertWithinLimit(tx: Tx, tenantId: string, key: LimitKey, adding = 1): Promise<void> {
  const plan = await getEffectivePlan(tx);
  if (!plan || !isSubscriptionUsable(plan)) {
    throw new UserError("Your subscription is not active. Please update your plan to continue.");
  }
  const max = limitFor(plan.limits, key);
  if (max === null) return;
  const current = await currentUsage(tx, tenantId, key);
  if (current + adding > max) {
    throw new UserError(`Your ${plan.planName} plan allows ${max} ${LIMIT_LABELS[key]}. Upgrade your plan to add more.`);
  }
}

export async function assertFeature(tx: Tx, feature: "dataExport" | "advancedAnalytics" | "integrations"): Promise<void> {
  const plan = await getEffectivePlan(tx);
  if (!plan || !isSubscriptionUsable(plan) || !plan.limits[feature]) {
    throw new UserError("This feature isn't included in your current plan.");
  }
}
