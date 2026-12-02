import { describe, expect, it } from "vitest";
import {
  and,
  cond,
  evaluateGroup,
  or,
  ruleGroupSchema,
  systemSegmentPresets,
  upcomingMonthDays,
  validateRuleComplexity,
  type EvaluableCustomer,
} from "@/lib/segments/rules";

const now = new Date("2026-12-28T10:00:00Z");
const tz = "Africa/Accra";
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

const customer = (over: Partial<EvaluableCustomer> = {}): EvaluableCustomer => ({
  createdAt: daysAgo(100),
  lastPurchaseAt: daysAgo(70),
  lastInteractionAt: null,
  totalPurchases: 4,
  totalValue: 1200,
  purchaseFrequencyDays: 20,
  health: "active",
  tags: ["VIP Club"],
  birthMonth: 1,
  birthDay: 2,
  country: "GH",
  source: "walk-in",
  category: null,
  appointmentCount: 0,
  smsMarketingConsent: "granted",
  customFields: { size: "M", visits: 7 },
  ...over,
});

describe("segment rule evaluation", () => {
  it("supports AND/OR groups", () => {
    const rules = or(and(cond("total_value", "gte", 1000), cond("country", "eq", "gh")), cond("tag", "eq", "nobody"));
    expect(evaluateGroup(rules, customer(), now, tz)).toBe(true);
    expect(evaluateGroup(rules, customer({ totalValue: 10 }), now, tz)).toBe(false);
  });

  it("implements the inactive-customers preset (no purchase within N days)", () => {
    const [inactive] = systemSegmentPresets({ inactiveAfterDays: 60, highValueThreshold: 1000 });
    expect(evaluateGroup(inactive.rules, customer({ lastPurchaseAt: daysAgo(61) }), now, tz)).toBe(true);
    expect(evaluateGroup(inactive.rules, customer({ lastPurchaseAt: daysAgo(10) }), now, tz)).toBe(false);
    // never purchased & added long ago counts as inactive
    expect(evaluateGroup(inactive.rules, customer({ lastPurchaseAt: null, totalPurchases: 0 }), now, tz)).toBe(true);
  });

  it("handles birthday windows across the year boundary in the tenant timezone", () => {
    const rules = and(cond("birthday_within_days", "lte", 7));
    expect(evaluateGroup(rules, customer({ birthMonth: 1, birthDay: 2 }), now, tz)).toBe(true);
    expect(evaluateGroup(rules, customer({ birthMonth: 2, birthDay: 2 }), now, tz)).toBe(false);
  });

  it("celebrates Feb 29 birthdays on Feb 28 in non-leap years", () => {
    const window = upcomingMonthDays(new Date("2027-02-28T09:00:00Z"), "UTC", 1);
    expect(window).toEqual([{ month: 2, day: 28 }, { month: 2, day: 29 }]);
  });

  it("matches tags case-insensitively and custom fields", () => {
    expect(evaluateGroup(and(cond("tag", "eq", "vip club")), customer(), now, tz)).toBe(true);
    expect(evaluateGroup(and(cond("custom_field", "gte", 5, "visits")), customer(), now, tz)).toBe(true);
    expect(evaluateGroup(and(cond("custom_field", "eq", "L", "size")), customer(), now, tz)).toBe(false);
  });

  it("filters by consent status", () => {
    const rules = and(cond("sms_marketing_consent", "eq", "granted"));
    expect(evaluateGroup(rules, customer({ smsMarketingConsent: "withdrawn" }), now, tz)).toBe(false);
  });

  it("validates rule shape and complexity", () => {
    expect(ruleGroupSchema.safeParse({ type: "group", combinator: "xor", children: [] }).success).toBe(false);
    let deep = and(cond("total_value", "gt", 1));
    for (let i = 0; i < 6; i++) deep = and(deep);
    expect(validateRuleComplexity(deep)).toMatch(/nested/);
  });
});
