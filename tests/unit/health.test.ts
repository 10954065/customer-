import { describe, expect, it } from "vitest";
import { averagePurchaseGap, classifyHealth, type RetentionRules } from "@/lib/retention/health";

const rules: RetentionRules = {
  atRiskAfterDays: 45,
  inactiveAfterDays: 90,
  newCustomerDays: 30,
  vipLifetimeValue: 5000,
  vipPurchaseCount: 10,
  engagedWithinDays: 14,
  reactivatedWindowDays: 30,
};
const now = new Date("2026-06-01T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

const base = {
  createdAt: daysAgo(200),
  totalPurchases: 3,
  totalValue: 300,
  lastPurchaseAt: daysAgo(10),
  lastInteractionAt: null,
  previousGapDays: 20,
};

describe("classifyHealth", () => {
  it("marks a recently added customer with no purchase as new", () => {
    const r = classifyHealth({ ...base, createdAt: daysAgo(5), totalPurchases: 0, totalValue: 0, lastPurchaseAt: null, previousGapDays: null }, rules, now);
    expect(r.status).toBe("new");
    expect(r.reason).toMatch(/no purchase/i);
  });

  it("marks a customer as active within the at-risk threshold", () => {
    expect(classifyHealth(base, rules, now).status).toBe("active");
  });

  it("marks at risk after the configured threshold", () => {
    const r = classifyHealth({ ...base, lastPurchaseAt: daysAgo(50) }, rules, now);
    expect(r.status).toBe("at_risk");
    expect(r.reason).toContain("50 days");
  });

  it("marks inactive after the inactivity threshold", () => {
    expect(classifyHealth({ ...base, lastPurchaseAt: daysAgo(120) }, rules, now).status).toBe("inactive");
  });

  it("respects per-business thresholds (no universal retention cycle)", () => {
    const fastCycle = { ...rules, atRiskAfterDays: 7, inactiveAfterDays: 14 };
    expect(classifyHealth({ ...base, lastPurchaseAt: daysAgo(10) }, fastCycle, now).status).toBe("at_risk");
  });

  it("marks reactivated when a customer returns after an inactive gap", () => {
    const r = classifyHealth({ ...base, lastPurchaseAt: daysAgo(3), previousGapDays: 150 }, rules, now);
    expect(r.status).toBe("reactivated");
  });

  it("marks VIP by lifetime value or purchase count while not lapsed", () => {
    expect(classifyHealth({ ...base, totalValue: 6000 }, rules, now).status).toBe("vip");
    expect(classifyHealth({ ...base, totalPurchases: 12 }, rules, now).status).toBe("vip");
  });

  it("does not keep VIP status for lapsed customers", () => {
    expect(classifyHealth({ ...base, totalValue: 6000, lastPurchaseAt: daysAgo(100) }, rules, now).status).toBe("inactive");
  });

  it("marks engaged when recent interaction accompanies an active customer", () => {
    expect(classifyHealth({ ...base, lastInteractionAt: daysAgo(2) }, rules, now).status).toBe("engaged");
  });

  it("treats a customer added long ago who never purchased as inactive", () => {
    const r = classifyHealth({ ...base, totalPurchases: 0, lastPurchaseAt: null, previousGapDays: null, createdAt: daysAgo(100) }, rules, now);
    expect(r.status).toBe("inactive");
  });
});

describe("averagePurchaseGap", () => {
  it("returns null with fewer than two purchases", () => {
    expect(averagePurchaseGap([daysAgo(1)])).toBeNull();
  });
  it("averages the gaps between consecutive purchases", () => {
    expect(averagePurchaseGap([daysAgo(30), daysAgo(20), daysAgo(0)])).toBe(15);
  });
});
