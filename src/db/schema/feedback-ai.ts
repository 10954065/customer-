/** Feedback, complaints and AI usage tables. */
import {
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
  boolean,
} from "drizzle-orm/pg-core";
import { customers } from "./customers";
import { tenants } from "./tenancy";
import { createdAt, id, tsz, updatedAt } from "./_shared";

export const feedbackRequests = pgTable(
  "feedback_requests",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    /** SHA-256 of the public link token. */
    tokenHash: text("token_hash").notNull(),
    question: text("question").notNull(),
    context: text("context"),
    messageId: uuid("message_id"),
    expiresAt: tsz("expires_at").notNull(),
    respondedAt: tsz("responded_at"),
    createdByUserId: text("created_by_user_id"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("feedback_token_uq").on(t.tokenHash),
    index("feedback_request_tenant_idx").on(t.tenantId, t.createdAt),
  ],
);

export const feedbackResponses = pgTable(
  "feedback_responses",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    requestId: uuid("request_id").references(() => feedbackRequests.id, { onDelete: "set null" }),
    /** 1-5 */
    rating: smallint("rating"),
    comment: text("comment"),
    /** "link" | "staff" | "import" */
    source: text("source").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("feedback_response_tenant_idx").on(t.tenantId, t.createdAt)],
);

export const complaintStatus = pgEnum("complaint_status", [
  "new",
  "assigned",
  "in_progress",
  "awaiting_customer",
  "resolved",
  "closed",
]);

export const complaints = pgTable(
  "complaints",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    description: text("description"),
    category: text("category"),
    severity: text("severity").notNull().default("medium"),
    status: complaintStatus("status").notNull().default("new"),
    assignedToUserId: text("assigned_to_user_id"),
    resolution: text("resolution"),
    resolvedAt: tsz("resolved_at"),
    feedbackResponseId: uuid("feedback_response_id"),
    createdByUserId: text("created_by_user_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("complaint_tenant_status_idx").on(t.tenantId, t.status, t.createdAt)],
);

export const complaintUpdates = pgTable(
  "complaint_updates",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    complaintId: uuid("complaint_id")
      .notNull()
      .references(() => complaints.id, { onDelete: "cascade" }),
    authorUserId: text("author_user_id"),
    fromStatus: complaintStatus("from_status"),
    toStatus: complaintStatus("to_status"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("complaint_update_idx").on(t.tenantId, t.complaintId)],
);

// ---------------------------------------------------------------------------
// AI (Sunleon AI Gateway)
// ---------------------------------------------------------------------------

export const aiRequestStatus = pgEnum("ai_request_status", [
  "succeeded",
  "failed",
  "rejected_limit",
  "rejected_disabled",
  "invalid_response",
]);

/**
 * One row per AI gateway call. Token counts come ONLY from the provider's
 * `usage` object; cost is computed from the configured pricing table and is
 * null when no pricing is configured. tenant_id is nullable for platform calls.
 */
export const aiRequests = pgTable(
  "ai_requests",
  {
    id: id(),
    tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "cascade" }),
    userId: text("user_id"),
    /** Gateway-generated request id (also sent to logs). */
    requestId: text("request_id").notNull(),
    /** Provider-side id (Groq: x_groq.id). */
    providerRequestId: text("provider_request_id"),
    product: text("product").notNull().default("customerloop"),
    task: text("task").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    status: aiRequestStatus("status").notNull(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    totalTokens: integer("total_tokens"),
    estimatedCostUsd: numeric("estimated_cost_usd", { precision: 12, scale: 6 }),
    latencyMs: integer("latency_ms"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("ai_request_id_uq").on(t.requestId),
    index("ai_request_tenant_created_idx").on(t.tenantId, t.createdAt),
    index("ai_request_created_idx").on(t.createdAt),
  ],
);

/** Platform-managed model configuration and pricing (per 1M tokens, USD). */
export const aiModelConfigurations = pgTable(
  "ai_model_configurations",
  {
    id: id(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    inputPricePerMillion: numeric("input_price_per_million", { precision: 12, scale: 6 }),
    outputPricePerMillion: numeric("output_price_per_million", { precision: 12, scale: 6 }),
    isEnabled: boolean("is_enabled").notNull().default(true),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("ai_model_uq").on(t.provider, t.model)],
);

/** Admin adjustments to a tenant's AI allowance for a given month (YYYY-MM). */
export const aiTenantAllowances = pgTable(
  "ai_tenant_allowances",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    period: text("period").notNull(),
    extraTokens: integer("extra_tokens").notNull().default(0),
    extraRequests: integer("extra_requests").notNull().default(0),
    reason: text("reason"),
    grantedBy: text("granted_by"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index("ai_allowance_tenant_period_idx").on(t.tenantId, t.period)],
);
