import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { appointments, customerTags, customers, tags } from "@/db/schema";
import {
  upcomingMonthDays,
  type Operator,
  type SegmentCondition,
  type SegmentRuleGroup,
} from "@/lib/segments/rules";

/**
 * Compile a segment rule tree into a parameterised SQL predicate over the
 * `customers` table. All user values are bound as parameters (never
 * interpolated), and identifiers come only from the fixed field map below,
 * so rules cannot inject SQL. Semantics mirror evaluateGroup() in
 * src/lib/segments/rules.ts.
 */

const TRUE = sql`true`;
const FALSE = sql`false`;

function numericCompare(expr: SQL, op: Operator, value: SegmentCondition["value"]): SQL {
  switch (op) {
    case "eq": return sql`${expr} = ${Number(value)}`;
    case "neq": return sql`${expr} <> ${Number(value)}`;
    case "gt": return sql`${expr} > ${Number(value)}`;
    case "gte": return sql`${expr} >= ${Number(value)}`;
    case "lt": return sql`${expr} < ${Number(value)}`;
    case "lte": return sql`${expr} <= ${Number(value)}`;
    case "between": {
      if (!Array.isArray(value) || value.length !== 2) return FALSE;
      return sql`${expr} between ${Number(value[0])} and ${Number(value[1])}`;
    }
    case "in": {
      if (!Array.isArray(value) || value.length === 0) return FALSE;
      return sql`${expr} in (${sql.join(value.map((v) => sql`${Number(v)}`), sql`, `)})`;
    }
    case "is_empty": return sql`${expr} is null`;
    case "is_not_empty": return sql`${expr} is not null`;
    default: return FALSE;
  }
}

function textCompare(expr: SQL, op: Operator, value: SegmentCondition["value"]): SQL {
  const lower = sql`lower(${expr})`;
  switch (op) {
    case "eq": return sql`${lower} = ${String(value ?? "").toLowerCase()}`;
    case "neq": return sql`(${expr} is null or ${lower} <> ${String(value ?? "").toLowerCase()})`;
    case "contains": return sql`${lower} like ${`%${String(value ?? "").toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`}`;
    case "in": {
      if (!Array.isArray(value) || value.length === 0) return FALSE;
      return sql`${lower} in (${sql.join(value.map((v) => sql`${String(v).toLowerCase()}`), sql`, `)})`;
    }
    case "is_empty": return sql`(${expr} is null or ${expr} = '')`;
    case "is_not_empty": return sql`(${expr} is not null and ${expr} <> '')`;
    default: return FALSE;
  }
}

/** Whole days elapsed since a timestamp column (null when the column is null). */
function daysSince(col: SQL, now: Date): SQL {
  return sql`floor(extract(epoch from (${now.toISOString()}::timestamptz - ${col})) / 86400)`;
}

export function compileCondition(c: SegmentCondition, ctx: { now: Date; timeZone: string }): SQL {
  const { now, timeZone } = ctx;
  switch (c.field) {
    case "created_days_ago":
      return numericCompare(daysSince(sql`${customers.createdAt}`, now), c.op, c.value);
    case "last_purchase_days_ago":
      return sql`(${customers.lastPurchaseAt} is not null and ${numericCompare(daysSince(sql`${customers.lastPurchaseAt}`, now), c.op, c.value)})`;
    case "last_interaction_days_ago":
      return sql`(${customers.lastInteractionAt} is not null and ${numericCompare(daysSince(sql`${customers.lastInteractionAt}`, now), c.op, c.value)})`;
    case "total_purchases":
      return numericCompare(sql`${customers.totalPurchases}`, c.op, c.value);
    case "total_value":
      return numericCompare(sql`${customers.totalValue}`, c.op, c.value);
    case "purchase_frequency_days":
      return sql`(${customers.purchaseFrequencyDays} is not null and ${numericCompare(sql`${customers.purchaseFrequencyDays}`, c.op, c.value)})`;
    case "has_purchased":
      return c.value === true || c.value === "true" ? sql`${customers.totalPurchases} > 0` : sql`${customers.totalPurchases} = 0`;
    case "health":
      return textCompare(sql`coalesce(${customers.healthOverride}, ${customers.health})::text`, c.op, c.value);
    case "tag": {
      const tagIn = (names: string[]) =>
        sql`exists (select 1 from ${customerTags} ct join ${tags} t on t.id = ct.tag_id
                    where ct.customer_id = ${customers.id}
                      and lower(t.name) in (${sql.join(names.map((n) => sql`${n.toLowerCase()}`), sql`, `)}))`;
      const anyTag = sql`exists (select 1 from ${customerTags} ct where ct.customer_id = ${customers.id})`;
      if (c.op === "is_empty") return sql`not ${anyTag}`;
      if (c.op === "is_not_empty") return anyTag;
      if (c.op === "in") return Array.isArray(c.value) && c.value.length ? tagIn(c.value.map(String)) : FALSE;
      if (c.op === "neq") return sql`not ${tagIn([String(c.value ?? "")])}`;
      return tagIn([String(c.value ?? "")]);
    }
    case "birthday_month":
      return numericCompare(sql`${customers.birthMonth}`, c.op, c.value);
    case "birthday_within_days": {
      const window = upcomingMonthDays(now, timeZone, Number(c.value ?? 7));
      const pairs = sql.join(window.map((d) => sql`(${d.month}::smallint, ${d.day}::smallint)`), sql`, `);
      return sql`(${customers.birthMonth}, ${customers.birthDay}) in (${pairs})`;
    }
    case "country":
      return textCompare(sql`${customers.country}`, c.op, c.value);
    case "source":
      return textCompare(sql`${customers.source}`, c.op, c.value);
    case "category":
      return textCompare(sql`${customers.category}`, c.op, c.value);
    case "appointment_count":
      return numericCompare(sql`(select count(*) from ${appointments} a where a.customer_id = ${customers.id})`, c.op, c.value);
    case "sms_marketing_consent":
      return textCompare(sql`${customers.smsMarketingConsent}`, c.op, c.value);
    case "custom_field": {
      if (!c.key) return FALSE;
      const textExpr = sql`(${customers.customFields} ->> ${c.key})`;
      if (typeof c.value === "number" || ["gt", "gte", "lt", "lte", "between"].includes(c.op)) {
        // Only compare numerically when the stored value is numeric.
        const numeric = sql`case when ${textExpr} ~ '^-?[0-9]+(\\.[0-9]+)?$' then ${textExpr}::numeric end`;
        return numericCompare(numeric, c.op, c.value);
      }
      if (c.op === "contains") {
        // Works for multi-select arrays and plain strings.
        return sql`(${customers.customFields} -> ${c.key} @> ${JSON.stringify([String(c.value)])}::jsonb
                    or ${textCompare(textExpr, "contains", c.value)})`;
      }
      return textCompare(textExpr, c.op, c.value);
    }
  }
}

export function compileGroup(g: SegmentRuleGroup, ctx: { now: Date; timeZone: string }): SQL {
  if (g.children.length === 0) return TRUE;
  const parts = g.children.map((child) => sql`(${child.type === "group" ? compileGroup(child, ctx) : compileCondition(child, ctx)})`);
  return sql.join(parts, g.combinator === "and" ? sql` and ` : sql` or `);
}
