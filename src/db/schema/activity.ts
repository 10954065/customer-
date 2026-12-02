/** Business activity: transactions, catalogue, appointments, tasks, loyalty. All tenant-owned (RLS). */
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { customers } from "./customers";
import { businessLocations } from "./business";
import { tenants } from "./tenancy";
import { createdAt, id, tsz, updatedAt } from "./_shared";

export const productsOrServices = pgTable(
  "products_or_services",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("product"),
    name: text("name").notNull(),
    category: text("category"),
    sku: text("sku"),
    price: numeric("price", { precision: 14, scale: 2 }),
    /** For services: typical return interval used for return-visit reminders. */
    returnIntervalDays: integer("return_interval_days"),
    durationMinutes: integer("duration_minutes"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("product_tenant_idx").on(t.tenantId, t.kind)],
);

export const transactionKind = pgEnum("transaction_kind", ["purchase", "service", "booking", "refund"]);

export const transactions = pgTable(
  "transactions",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    kind: transactionKind("kind").notNull().default("purchase"),
    /** Total amount in the tenant's currency (refunds are positive amounts with kind=refund). */
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    currency: text("currency").notNull(),
    occurredAt: tsz("occurred_at").notNull(),
    locationId: uuid("location_id").references(() => businessLocations.id, { onDelete: "set null" }),
    reference: text("reference"),
    notes: text("notes"),
    /** "manual" | "import" | integration code (future POS/e-commerce feeds). */
    source: text("source").notNull().default("manual"),
    /** Idempotency key for imported / integrated transactions. */
    externalId: text("external_id"),
    /** Campaign attributed by the conversion window (verified by a real transaction). */
    attributedCampaignId: uuid("attributed_campaign_id"),
    recordedByUserId: text("recorded_by_user_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("txn_customer_idx").on(t.tenantId, t.customerId, t.occurredAt),
    index("txn_tenant_date_idx").on(t.tenantId, t.occurredAt),
    uniqueIndex("txn_external_uq").on(t.tenantId, t.source, t.externalId),
  ],
);

export const transactionItems = pgTable(
  "transaction_items",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => productsOrServices.id, { onDelete: "set null" }),
    description: text("description").notNull(),
    quantity: numeric("quantity", { precision: 12, scale: 3 }).notNull().default("1"),
    unitPrice: numeric("unit_price", { precision: 14, scale: 2 }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("txn_item_txn_idx").on(t.tenantId, t.transactionId)],
);

export const appointmentStatus = pgEnum("appointment_status", [
  "scheduled",
  "confirmed",
  "completed",
  "cancelled",
  "missed",
  "rescheduled",
]);

export const appointments = pgTable(
  "appointments",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    startsAt: tsz("starts_at").notNull(),
    endsAt: tsz("ends_at"),
    status: appointmentStatus("status").notNull().default("scheduled"),
    staffUserId: text("staff_user_id"),
    locationId: uuid("location_id").references(() => businessLocations.id, { onDelete: "set null" }),
    notes: text("notes"),
    /** Points at the appointment that replaced this one when rescheduled. */
    rescheduledToId: uuid("rescheduled_to_id"),
    reminderSentAt: tsz("reminder_sent_at"),
    createdByUserId: text("created_by_user_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("appt_tenant_start_idx").on(t.tenantId, t.startsAt),
    index("appt_customer_idx").on(t.tenantId, t.customerId, t.startsAt),
  ],
);

export const appointmentServices = pgTable(
  "appointment_services",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    appointmentId: uuid("appointment_id")
      .notNull()
      .references(() => appointments.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => productsOrServices.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("appt_service_uq").on(t.appointmentId, t.serviceId)],
);

export const taskStatus = pgEnum("task_status", ["open", "in_progress", "completed", "cancelled"]);
export const taskPriority = pgEnum("task_priority", ["low", "medium", "high", "urgent"]);

export const followUpTasks = pgTable(
  "follow_up_tasks",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    status: taskStatus("status").notNull().default("open"),
    priority: taskPriority("priority").notNull().default("medium"),
    dueAt: tsz("due_at"),
    assignedToUserId: text("assigned_to_user_id"),
    /** RFC-5545-lite recurrence: { every: number, unit: "day"|"week"|"month" } */
    recurrence: jsonb("recurrence").$type<{ every: number; unit: "day" | "week" | "month" } | null>(),
    parentTaskId: uuid("parent_task_id"),
    outcome: text("outcome"),
    completedAt: tsz("completed_at"),
    /** "manual" | "automation" | "complaint" | "ai_suggestion" */
    source: text("source").notNull().default("manual"),
    sourceRef: text("source_ref"),
    createdByUserId: text("created_by_user_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("task_tenant_status_due_idx").on(t.tenantId, t.status, t.dueAt),
    index("task_assignee_idx").on(t.tenantId, t.assignedToUserId, t.status),
    index("task_customer_idx").on(t.tenantId, t.customerId),
  ],
);

export const taskComments = pgTable(
  "task_comments",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    taskId: uuid("task_id")
      .notNull()
      .references(() => followUpTasks.id, { onDelete: "cascade" }),
    authorUserId: text("author_user_id"),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("task_comment_task_idx").on(t.tenantId, t.taskId)],
);

export type LoyaltyRules = {
  /** Points earned per 1 unit of currency spent (0 disables spend-based points). */
  pointsPerCurrencyUnit: number;
  /** Fixed points per visit/purchase (0 disables). */
  pointsPerVisit: number;
  /** Points expire after this many days (null = never). */
  expiryDays: number | null;
  /** Purchase-count milestones that trigger appreciation (e.g. [5, 10, 25]). */
  milestones: number[];
};

export const loyaltyPrograms = pgTable(
  "loyalty_programs",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    isActive: boolean("is_active").notNull().default(false),
    rules: jsonb("rules").$type<LoyaltyRules>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("loyalty_program_tenant_uq").on(t.tenantId)],
);

export const loyaltyRewards = pgTable(
  "loyalty_rewards",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    pointsCost: integer("points_cost").notNull(),
    description: text("description"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("loyalty_reward_tenant_idx").on(t.tenantId)],
);

export const loyaltyEntryKind = pgEnum("loyalty_entry_kind", ["earn", "redeem", "adjust", "expire"]);

/** Append-only points ledger. customers.loyalty_points is a cached sum of this ledger. */
export const loyaltyTransactions = pgTable(
  "loyalty_transactions",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    kind: loyaltyEntryKind("kind").notNull(),
    /** Signed: positive for earn/adjust-up, negative for redeem/expire/adjust-down. */
    points: integer("points").notNull(),
    reason: text("reason").notNull(),
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    rewardId: uuid("reward_id").references(() => loyaltyRewards.id, { onDelete: "set null" }),
    expiresAt: tsz("expires_at"),
    actorUserId: text("actor_user_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("loyalty_txn_customer_idx").on(t.tenantId, t.customerId, t.createdAt),
    uniqueIndex("loyalty_earn_per_txn_uq").on(t.transactionId, t.kind),
  ],
);

/** Daily snapshot of health status distribution for retention trend charts. */
export const customerHealthSnapshots = pgTable(
  "customer_health_snapshots",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    /** Tenant-local date, YYYY-MM-DD */
    snapshotDate: text("snapshot_date").notNull(),
    counts: jsonb("counts").$type<Record<string, number>>().notNull(),
    totalCustomers: integer("total_customers").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("health_snapshot_uq").on(t.tenantId, t.snapshotDate)],
);
