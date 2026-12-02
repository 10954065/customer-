import { z } from "zod";

/**
 * Segment rule model (stored as JSON in customer_segments.rules).
 * A segment is a tree of AND/OR groups over customer conditions. The same
 * model is compiled to SQL on the server (src/server/segments/compile.ts) and
 * evaluated in memory here for previews and tests.
 */

export const SEGMENT_FIELDS = {
  created_days_ago: { label: "Days since customer was created", kind: "number" },
  last_purchase_days_ago: { label: "Days since last purchase", kind: "number" },
  last_interaction_days_ago: { label: "Days since last interaction", kind: "number" },
  total_purchases: { label: "Number of purchases", kind: "number" },
  total_value: { label: "Total spending (lifetime value)", kind: "number" },
  purchase_frequency_days: { label: "Average days between purchases", kind: "number" },
  has_purchased: { label: "Has ever purchased", kind: "boolean" },
  health: { label: "Customer status", kind: "enum" },
  tag: { label: "Tag", kind: "tag" },
  birthday_month: { label: "Birthday month", kind: "number" },
  birthday_within_days: { label: "Birthday within the next N days", kind: "window" },
  country: { label: "Country", kind: "text" },
  source: { label: "Customer source", kind: "text" },
  category: { label: "Customer category", kind: "text" },
  appointment_count: { label: "Number of appointments", kind: "number" },
  sms_marketing_consent: { label: "SMS marketing consent", kind: "consent" },
  custom_field: { label: "Custom field", kind: "custom" },
} as const;

export type SegmentField = keyof typeof SEGMENT_FIELDS;

export const OPERATORS = ["eq", "neq", "gt", "gte", "lt", "lte", "between", "in", "contains", "is_empty", "is_not_empty"] as const;
export type Operator = (typeof OPERATORS)[number];

export const OPERATOR_LABELS: Record<Operator, string> = {
  eq: "is",
  neq: "is not",
  gt: "greater than",
  gte: "at least",
  lt: "less than",
  lte: "at most",
  between: "between",
  in: "is any of",
  contains: "contains",
  is_empty: "is empty",
  is_not_empty: "is not empty",
};

export const HEALTH_VALUES = ["new", "active", "engaged", "at_risk", "inactive", "reactivated", "vip"] as const;

const scalar = z.union([z.string().max(200), z.number(), z.boolean()]);

export const conditionSchema = z.object({
  type: z.literal("condition"),
  field: z.enum(Object.keys(SEGMENT_FIELDS) as [SegmentField, ...SegmentField[]]),
  op: z.enum(OPERATORS),
  value: z.union([scalar, z.array(scalar).max(100)]).optional(),
  /** For custom_field conditions: the custom field key. */
  key: z
    .string()
    .regex(/^[a-z0-9_]{1,64}$/)
    .optional(),
});

export type SegmentCondition = z.infer<typeof conditionSchema>;

export type SegmentRuleGroup = {
  type: "group";
  combinator: "and" | "or";
  children: (SegmentCondition | SegmentRuleGroup)[];
};

export const ruleGroupSchema: z.ZodType<SegmentRuleGroup> = z.lazy(() =>
  z.object({
    type: z.literal("group"),
    combinator: z.enum(["and", "or"]),
    children: z.array(z.union([conditionSchema, ruleGroupSchema])).max(50),
  }),
);

export function emptyGroup(combinator: "and" | "or" = "and"): SegmentRuleGroup {
  return { type: "group", combinator, children: [] };
}

export function cond(field: SegmentField, op: Operator, value?: SegmentCondition["value"], key?: string): SegmentCondition {
  return { type: "condition", field, op, value, ...(key ? { key } : {}) };
}

export function and(...children: (SegmentCondition | SegmentRuleGroup)[]): SegmentRuleGroup {
  return { type: "group", combinator: "and", children };
}

export function or(...children: (SegmentCondition | SegmentRuleGroup)[]): SegmentRuleGroup {
  return { type: "group", combinator: "or", children };
}

/** Depth/size guard so user-built rules cannot produce pathological queries. */
export function validateRuleComplexity(group: SegmentRuleGroup, depth = 0): string | null {
  if (depth > 4) return "Rules can be nested at most 4 levels deep.";
  if (group.children.length > 50) return "A group can contain at most 50 conditions.";
  for (const child of group.children) {
    if (child.type === "group") {
      const err = validateRuleComplexity(child, depth + 1);
      if (err) return err;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Date helpers (timezone aware)
// ---------------------------------------------------------------------------

/** Year/month/day of `date` in the given IANA timezone. */
export function localMonthDay(date: Date, timeZone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/**
 * (month, day) pairs for the next `days` days starting today (inclusive) in
 * the tenant's timezone. Feb-29 birthdays are celebrated on Feb 28 in
 * non-leap years.
 */
export function upcomingMonthDays(now: Date, timeZone: string, days: number): { month: number; day: number }[] {
  const today = localMonthDay(now, timeZone);
  const base = Date.UTC(today.year, today.month - 1, today.day);
  const out: { month: number; day: number }[] = [];
  for (let i = 0; i < Math.max(1, days); i++) {
    const d = new Date(base + i * 86_400_000);
    const month = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    out.push({ month, day });
    if (month === 2 && day === 28 && !isLeapYear(d.getUTCFullYear())) out.push({ month: 2, day: 29 });
  }
  return out;
}

// ---------------------------------------------------------------------------
// In-memory evaluation (previews, tests). Mirrors the SQL compiler semantics.
// ---------------------------------------------------------------------------

export type EvaluableCustomer = {
  createdAt: Date;
  lastPurchaseAt: Date | null;
  lastInteractionAt: Date | null;
  totalPurchases: number;
  totalValue: number;
  purchaseFrequencyDays: number | null;
  health: string;
  tags: string[];
  birthMonth: number | null;
  birthDay: number | null;
  country: string | null;
  source: string | null;
  category: string | null;
  appointmentCount: number;
  smsMarketingConsent: string;
  customFields: Record<string, unknown>;
};

const DAY = 86_400_000;
const daysSince = (d: Date | null, now: Date) => (d ? Math.floor((now.getTime() - d.getTime()) / DAY) : null);

function compare(op: Operator, actual: unknown, expected: SegmentCondition["value"]): boolean {
  if (op === "is_empty") return actual === null || actual === undefined || actual === "" || (Array.isArray(actual) && actual.length === 0);
  if (op === "is_not_empty") return !compare("is_empty", actual, expected);
  if (actual === null || actual === undefined) return false;
  if (op === "in") return Array.isArray(expected) && expected.map((v) => String(v).toLowerCase()).includes(String(actual).toLowerCase());
  if (op === "contains") {
    if (Array.isArray(actual)) return actual.map((a) => String(a).toLowerCase()).includes(String(expected).toLowerCase());
    return String(actual).toLowerCase().includes(String(expected).toLowerCase());
  }
  if (op === "between") {
    if (!Array.isArray(expected) || expected.length !== 2) return false;
    const n = Number(actual);
    return n >= Number(expected[0]) && n <= Number(expected[1]);
  }
  if (typeof actual === "number" || op === "gt" || op === "gte" || op === "lt" || op === "lte") {
    const a = Number(actual);
    const e = Number(expected);
    switch (op) {
      case "eq": return a === e;
      case "neq": return a !== e;
      case "gt": return a > e;
      case "gte": return a >= e;
      case "lt": return a < e;
      case "lte": return a <= e;
    }
  }
  const a = String(actual).toLowerCase();
  const e = String(expected).toLowerCase();
  if (op === "eq") return a === e;
  if (op === "neq") return a !== e;
  return false;
}

export function evaluateCondition(c: SegmentCondition, cust: EvaluableCustomer, now: Date, timeZone: string): boolean {
  switch (c.field) {
    case "created_days_ago": return compare(c.op, daysSince(cust.createdAt, now), c.value);
    case "last_purchase_days_ago": return compare(c.op, daysSince(cust.lastPurchaseAt, now), c.value);
    case "last_interaction_days_ago": return compare(c.op, daysSince(cust.lastInteractionAt, now), c.value);
    case "total_purchases": return compare(c.op, cust.totalPurchases, c.value);
    case "total_value": return compare(c.op, cust.totalValue, c.value);
    case "purchase_frequency_days": return compare(c.op, cust.purchaseFrequencyDays, c.value);
    case "has_purchased": return (cust.totalPurchases > 0) === (c.value === true || c.value === "true");
    case "health": return compare(c.op, cust.health, c.value);
    case "tag": {
      const tags = cust.tags.map((t) => t.toLowerCase());
      if (c.op === "is_empty") return tags.length === 0;
      if (c.op === "is_not_empty") return tags.length > 0;
      if (c.op === "neq") return !tags.includes(String(c.value).toLowerCase());
      if (c.op === "in") return Array.isArray(c.value) && c.value.some((v) => tags.includes(String(v).toLowerCase()));
      return tags.includes(String(c.value).toLowerCase());
    }
    case "birthday_month": return compare(c.op, cust.birthMonth, c.value);
    case "birthday_within_days": {
      // Window semantics: the value is N; the operator is ignored.
      if (cust.birthMonth === null || cust.birthDay === null) return false;
      const window = upcomingMonthDays(now, timeZone, Number(c.value ?? 7));
      return window.some((d) => d.month === cust.birthMonth && d.day === cust.birthDay);
    }
    case "country": return compare(c.op, cust.country, c.value);
    case "source": return compare(c.op, cust.source, c.value);
    case "category": return compare(c.op, cust.category, c.value);
    case "appointment_count": return compare(c.op, cust.appointmentCount, c.value);
    case "sms_marketing_consent": return compare(c.op, cust.smsMarketingConsent, c.value);
    case "custom_field": return c.key ? compare(c.op, cust.customFields[c.key] ?? null, c.value) : false;
  }
}

export function evaluateGroup(g: SegmentRuleGroup, cust: EvaluableCustomer, now: Date, timeZone: string): boolean {
  if (g.children.length === 0) return true; // empty group matches everyone
  const results = g.children.map((child) =>
    child.type === "group" ? evaluateGroup(child, cust, now, timeZone) : evaluateCondition(child, cust, now, timeZone),
  );
  return g.combinator === "and" ? results.every(Boolean) : results.some(Boolean);
}

// ---------------------------------------------------------------------------
// System segment presets (seeded per tenant; editable).
// ---------------------------------------------------------------------------

export function systemSegmentPresets(opts: { inactiveAfterDays: number; highValueThreshold: number }) {
  return [
    {
      key: "inactive",
      name: "Inactive customers",
      description: `Customers with no purchase in the last ${opts.inactiveAfterDays} days.`,
      rules: or(
        cond("last_purchase_days_ago", "gte", opts.inactiveAfterDays),
        and(cond("has_purchased", "eq", false), cond("created_days_ago", "gte", opts.inactiveAfterDays)),
      ),
    },
    {
      key: "high_value",
      name: "High-value customers",
      description: `Lifetime value of ${opts.highValueThreshold} or more.`,
      rules: and(cond("total_value", "gte", opts.highValueThreshold)),
    },
    {
      key: "birthdays_7d",
      name: "Birthdays in the next 7 days",
      description: "Customers whose birthday falls within the next seven days.",
      rules: and(cond("birthday_within_days", "lte", 7)),
    },
    {
      key: "new_30d",
      name: "New customers",
      description: "Customers added within the last 30 days.",
      rules: and(cond("created_days_ago", "lte", 30)),
    },
    {
      key: "repeat",
      name: "Repeat customers",
      description: "Customers with more than three recorded purchases.",
      rules: and(cond("total_purchases", "gt", 3)),
    },
  ];
}
