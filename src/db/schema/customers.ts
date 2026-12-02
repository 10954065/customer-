/** Customer CRM tables. All tenant-owned (RLS). */
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { tenants } from "./tenancy";
import { createdAt, id, tsz, updatedAt } from "./_shared";

export const customerHealth = pgEnum("customer_health", [
  "new",
  "active",
  "engaged",
  "at_risk",
  "inactive",
  "reactivated",
  "vip",
]);

export const customerLifecycle = pgEnum("customer_lifecycle", ["active", "archived", "merged"]);

export const customers = pgTable(
  "customers",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    firstName: text("first_name"),
    lastName: text("last_name"),
    /** Display name; derived from first/last when not given explicitly. */
    fullName: text("full_name").notNull(),
    /** E.164 normalised phone number. */
    phone: text("phone"),
    email: text("email"),
    /** ISO 3166-1 alpha-2 */
    country: text("country"),
    /** Birthday stored as month/day (+ optional year) so year-less birthdays work. */
    birthMonth: smallint("birth_month"),
    birthDay: smallint("birth_day"),
    birthYear: smallint("birth_year"),
    category: text("category"),
    source: text("source"),
    lifecycle: customerLifecycle("lifecycle").notNull().default("active"),
    /** Explainable health status computed by the retention engine (see healthReason). */
    health: customerHealth("health").notNull().default("new"),
    healthReason: text("health_reason"),
    healthUpdatedAt: tsz("health_updated_at"),
    /** Manual override set by staff; the engine never overwrites it. */
    healthOverride: customerHealth("health_override"),
    assignedToUserId: text("assigned_to_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    customFields: jsonb("custom_fields").$type<Record<string, unknown>>().notNull().default({}),
    // Denormalised activity aggregates, recomputed from real transactions.
    totalPurchases: integer("total_purchases").notNull().default(0),
    totalValue: numeric("total_value", { precision: 14, scale: 2 }).notNull().default("0"),
    firstPurchaseAt: tsz("first_purchase_at"),
    lastPurchaseAt: tsz("last_purchase_at"),
    lastInteractionAt: tsz("last_interaction_at"),
    /** Average days between purchases (null with < 2 purchases). */
    purchaseFrequencyDays: numeric("purchase_frequency_days", { precision: 10, scale: 2 }),
    loyaltyPoints: integer("loyalty_points").notNull().default(0),
    /**
     * Cached latest marketing-consent status per channel. The append-only
     * consent_records ledger is authoritative; src/server/consent keeps these in sync.
     */
    smsMarketingConsent: text("sms_marketing_consent").notNull().default("unknown"),
    emailMarketingConsent: text("email_marketing_consent").notNull().default("unknown"),
    mergedIntoId: uuid("merged_into_id"),
    createdByUserId: text("created_by_user_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("customer_tenant_idx").on(t.tenantId, t.createdAt),
    index("customer_tenant_phone_idx").on(t.tenantId, t.phone),
    index("customer_tenant_email_idx").on(t.tenantId, sql`lower(${t.email})`),
    index("customer_tenant_health_idx").on(t.tenantId, t.health),
    index("customer_tenant_birthday_idx").on(t.tenantId, t.birthMonth, t.birthDay),
    index("customer_tenant_last_purchase_idx").on(t.tenantId, t.lastPurchaseAt),
    index("customer_assigned_idx").on(t.tenantId, t.assignedToUserId),
    index("customer_custom_fields_gin").using("gin", t.customFields),
    index("customer_name_search_idx").on(t.tenantId, sql`lower(${t.fullName})`),
  ],
);

export const tags = pgTable(
  "tags",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("slate"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("tag_tenant_name_uq").on(t.tenantId, sql`lower(${t.name})`)],
);

export const customerTags = pgTable(
  "customer_tags",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.customerId, t.tagId] }),
    index("customer_tags_tag_idx").on(t.tenantId, t.tagId),
  ],
);

export const customerAddresses = pgTable(
  "customer_addresses",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    label: text("label"),
    line1: text("line1"),
    line2: text("line2"),
    city: text("city"),
    region: text("region"),
    postalCode: text("postal_code"),
    country: text("country"),
    createdAt: createdAt(),
  },
  (t) => [index("customer_address_customer_idx").on(t.tenantId, t.customerId)],
);

export const occasionKind = pgEnum("occasion_kind", [
  "birthday",
  "wedding_anniversary",
  "customer_anniversary",
  "first_purchase_anniversary",
  "membership_anniversary",
  "custom",
]);

/** Important dates other than the birthday (which lives on the customer row). */
export const customerImportantDates = pgTable(
  "customer_important_dates",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    kind: occasionKind("kind").notNull(),
    label: text("label"),
    month: smallint("month").notNull(),
    day: smallint("day").notNull(),
    year: smallint("year"),
    createdAt: createdAt(),
  },
  (t) => [
    index("important_date_md_idx").on(t.tenantId, t.month, t.day),
    index("important_date_customer_idx").on(t.tenantId, t.customerId),
  ],
);

export const customerNotes = pgTable(
  "customer_notes",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    authorUserId: text("author_user_id"),
    body: text("body").notNull(),
    isPinned: boolean("is_pinned").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("note_customer_idx").on(t.tenantId, t.customerId, t.createdAt)],
);

/**
 * Unified customer activity timeline. Every meaningful event (created, purchase,
 * message, appointment, note, task, feedback, status change, merge, ...) is
 * appended here. Interactions logged by staff (calls, visits) use kind "interaction".
 */
export const customerEvents = pgTable(
  "customer_events",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    /** For staff-logged interactions: call, visit, whatsapp, email, meeting, other. */
    interactionType: text("interaction_type"),
    summary: text("summary").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>(),
    /** Whether this event counts as a customer interaction for "last interaction". */
    countsAsInteraction: boolean("counts_as_interaction").notNull().default(false),
    actorUserId: text("actor_user_id"),
    occurredAt: tsz("occurred_at").notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [
    index("customer_event_timeline_idx").on(t.tenantId, t.customerId, t.occurredAt),
    index("customer_event_kind_idx").on(t.tenantId, t.kind, t.occurredAt),
  ],
);

export const consentStatus = pgEnum("consent_status", ["granted", "withdrawn", "unknown"]);
export const consentPurpose = pgEnum("consent_purpose", ["marketing", "service"]);

/** Append-only consent ledger. The latest record per (customer, channel, purpose) is authoritative. */
export const consentRecords = pgTable(
  "consent_records",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    purpose: consentPurpose("purpose").notNull(),
    status: consentStatus("status").notNull(),
    /** e.g. form, import, staff, sms_stop_keyword, feedback_form */
    source: text("source").notNull(),
    note: text("note"),
    recordedByUserId: text("recorded_by_user_id"),
    recordedAt: tsz("recorded_at").notNull().defaultNow(),
  },
  (t) => [
    index("consent_customer_idx").on(t.tenantId, t.customerId, t.channel, t.purpose, t.recordedAt),
  ],
);

/**
 * Suppression list: addresses that must not receive messages on a channel
 * (opt-outs, hard failures, legal requests). Checked before every send.
 */
export const suppressionRecords = pgTable(
  "suppression_records",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    /** Normalised address (E.164 phone or lowercase email). */
    address: text("address").notNull(),
    /** "marketing" suppresses promotional only; "all" suppresses everything. */
    scope: text("scope").notNull().default("marketing"),
    reason: text("reason").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("suppression_uq").on(t.tenantId, t.channel, t.address, t.scope)],
);

export const segments = pgTable(
  "customer_segments",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    /** SegmentRuleGroup (see src/lib/segments/rules.ts) */
    rules: jsonb("rules").notNull(),
    memberCount: integer("member_count").notNull().default(0),
    lastEvaluatedAt: tsz("last_evaluated_at"),
    isSystem: boolean("is_system").notNull().default(false),
    createdByUserId: text("created_by_user_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("segment_tenant_idx").on(t.tenantId)],
);

/** Materialised segment membership, refreshed by the worker when customer data changes. */
export const segmentMemberships = pgTable(
  "segment_memberships",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    segmentId: uuid("segment_id")
      .notNull()
      .references(() => segments.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    addedAt: tsz("added_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.segmentId, t.customerId] }),
    index("segment_membership_customer_idx").on(t.tenantId, t.customerId),
  ],
);

export const importStatus = pgEnum("import_status", [
  "uploaded",
  "mapped",
  "validated",
  "importing",
  "completed",
  "failed",
]);

export const customerImports = pgTable(
  "customer_imports",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    status: importStatus("status").notNull().default("uploaded"),
    totalRows: integer("total_rows").notNull().default(0),
    importedRows: integer("imported_rows").notNull().default(0),
    skippedRows: integer("skipped_rows").notNull().default(0),
    errorRows: integer("error_rows").notNull().default(0),
    mapping: jsonb("mapping").$type<Record<string, string>>(),
    /** Row-level errors: [{ row, field, message }] (capped). */
    errors: jsonb("errors").$type<{ row: number; field: string; message: string }[]>(),
    duplicateStrategy: text("duplicate_strategy").notNull().default("skip"),
    createdByUserId: text("created_by_user_id"),
    createdAt: createdAt(),
    completedAt: tsz("completed_at"),
  },
  (t) => [index("import_tenant_idx").on(t.tenantId, t.createdAt)],
);
