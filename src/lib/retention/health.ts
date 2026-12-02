/**
 * Explainable customer health classification.
 *
 * Inputs are REAL recorded facts only (transactions and staff-logged
 * interactions). Message delivery is never treated as a purchase or return.
 * Every result carries a human-readable reason.
 */
import type { HealthStatus } from "@/lib/health";

export type RetentionRules = {
  atRiskAfterDays: number;
  inactiveAfterDays: number;
  newCustomerDays: number;
  vipLifetimeValue: number | null;
  vipPurchaseCount: number | null;
  engagedWithinDays: number;
  reactivatedWindowDays: number;
};

export type HealthInput = {
  createdAt: Date;
  totalPurchases: number;
  totalValue: number;
  lastPurchaseAt: Date | null;
  lastInteractionAt: Date | null;
  /** Gap (days) between the latest purchase and the purchase before it, if any. */
  previousGapDays: number | null;
};

export type HealthResult = { status: HealthStatus; reason: string };

const DAY = 86_400_000;
const daysBetween = (a: Date, b: Date) => Math.floor((b.getTime() - a.getTime()) / DAY);
/** Human phrasing: "today", "yesterday", "5 days ago". */
export function ago(days: number): string {
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

export function classifyHealth(input: HealthInput, rules: RetentionRules, now: Date): HealthResult {
  const ageDays = daysBetween(input.createdAt, now);

  // VIP takes precedence while the customer is not lapsed.
  const lapsedDays = input.lastPurchaseAt ? daysBetween(input.lastPurchaseAt, now) : null;
  const isLapsed = lapsedDays !== null && lapsedDays >= rules.atRiskAfterDays;
  const vipByValue = rules.vipLifetimeValue !== null && input.totalValue >= rules.vipLifetimeValue;
  const vipByCount = rules.vipPurchaseCount !== null && input.totalPurchases >= rules.vipPurchaseCount;
  if ((vipByValue || vipByCount) && !isLapsed) {
    return {
      status: "vip",
      reason: vipByValue
        ? `Lifetime value ${input.totalValue.toFixed(2)} meets the VIP threshold of ${rules.vipLifetimeValue}.`
        : `${input.totalPurchases} purchases meets the VIP threshold of ${rules.vipPurchaseCount}.`,
    };
  }

  if (input.lastPurchaseAt === null) {
    if (ageDays <= rules.newCustomerDays) {
      return { status: "new", reason: `Added ${ago(ageDays)} with no purchase recorded yet.` };
    }
    if (ageDays >= rules.inactiveAfterDays) {
      return { status: "inactive", reason: `No purchase recorded in the ${ageDays} days since this customer was added.` };
    }
    return { status: "at_risk", reason: `No purchase recorded ${ageDays} days after being added.` };
  }

  const since = lapsedDays!;
  if (since >= rules.inactiveAfterDays) {
    return { status: "inactive", reason: `Last purchase was ${since} days ago (inactive after ${rules.inactiveAfterDays}).` };
  }
  if (since >= rules.atRiskAfterDays) {
    return { status: "at_risk", reason: `Last purchase was ${since} days ago (at risk after ${rules.atRiskAfterDays}).` };
  }

  // Returned after a long gap → reactivated (for a limited window).
  if (
    input.previousGapDays !== null &&
    input.previousGapDays >= rules.inactiveAfterDays &&
    since <= rules.reactivatedWindowDays
  ) {
    return {
      status: "reactivated",
      reason: `Purchased ${ago(since)} after a ${input.previousGapDays}-day gap.`,
    };
  }

  if (ageDays <= rules.newCustomerDays && input.totalPurchases <= 1) {
    return { status: "new", reason: `New customer whose first purchase was ${ago(since)}.` };
  }

  if (input.lastInteractionAt && daysBetween(input.lastInteractionAt, now) <= rules.engagedWithinDays) {
    return {
      status: "engaged",
      reason: `Purchased ${ago(since)} and interacted with you ${ago(daysBetween(input.lastInteractionAt, now))}.`,
    };
  }

  return { status: "active", reason: `Last purchase was ${ago(since)}.` };
}

/** Average days between consecutive purchases (null with fewer than 2). */
export function averagePurchaseGap(purchaseDates: Date[]): number | null {
  if (purchaseDates.length < 2) return null;
  const sorted = [...purchaseDates].sort((a, b) => a.getTime() - b.getTime());
  const span = sorted[sorted.length - 1].getTime() - sorted[0].getTime();
  return Math.round((span / DAY / (sorted.length - 1)) * 100) / 100;
}
