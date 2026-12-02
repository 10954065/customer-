/** Integrations, messages, templates and campaigns. All tenant-owned (RLS). */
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
import { customers, segments } from "./customers";
import { tenants } from "./tenancy";
import { createdAt, id, tsz, updatedAt } from "./_shared";

export const integrationStatus = pgEnum("integration_status", [
  "unverified",
  "connected",
  "error",
  "disabled",
]);

/**
 * A business's own provider account (Bring Your Own Provider).
 * Credentials are AES-256-GCM encrypted (src/server/security/crypto.ts) and never leave the server.
 */
export const integrations = pgTable(
  "integrations",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    /** "arkesel" | "hubtel" */
    provider: text("provider").notNull(),
    channel: text("channel").notNull().default("sms"),
    label: text("label").notNull(),
    /** Encrypted JSON blob of provider credentials. */
    encryptedCredentials: text("encrypted_credentials").notNull(),
    /** Masked hint for the UI, e.g. "••••3f9a". */
    credentialHint: text("credential_hint").notNull(),
    senderId: text("sender_id").notNull(),
    status: integrationStatus("status").notNull().default("unverified"),
    /** The business explicitly selects exactly one active provider per channel. */
    isActive: boolean("is_active").notNull().default(false),
    /** Secret used to verify inbound callbacks (Arkesel webhook secret), encrypted. */
    encryptedWebhookSecret: text("encrypted_webhook_secret"),
    lastCheckedAt: tsz("last_checked_at"),
    lastCheckResult: jsonb("last_check_result").$type<Record<string, unknown>>(),
    lastError: text("last_error"),
    credentialsRotatedAt: tsz("credentials_rotated_at"),
    createdByUserId: text("created_by_user_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("integration_tenant_idx").on(t.tenantId, t.channel)],
);

export const integrationEvents = pgTable(
  "integration_events",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    integrationId: uuid("integration_id")
      .notNull()
      .references(() => integrations.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    ok: boolean("ok").notNull(),
    detail: jsonb("detail").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index("integration_event_idx").on(t.tenantId, t.integrationId, t.createdAt)],
);

/** Raw inbound provider callbacks, deduplicated by provider delivery id. */
export const providerWebhookEvents = pgTable(
  "provider_webhook_events",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    integrationId: uuid("integration_id")
      .notNull()
      .references(() => integrations.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    /** Provider's unique delivery id (e.g. X-Arkesel-Webhook-Id) or a payload hash. */
    externalEventId: text("external_event_id").notNull(),
    signatureValid: boolean("signature_valid").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    processedAt: tsz("processed_at"),
    error: text("error"),
    receivedAt: tsz("received_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("webhook_event_dedupe_uq").on(t.integrationId, t.externalEventId)],
);

export const messageTemplates = pgTable(
  "message_templates",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    channel: text("channel").notNull().default("sms"),
    /** "promotional" | "service" — determines consent rules. */
    purpose: text("purpose").notNull().default("promotional"),
    category: text("category"),
    body: text("body").notNull(),
    locale: text("locale"),
    createdByUserId: text("created_by_user_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("template_tenant_idx").on(t.tenantId)],
);

export const campaignStatus = pgEnum("campaign_status", [
  "draft",
  "pending_approval",
  "approved",
  "scheduled",
  "sending",
  "completed",
  "cancelled",
  "failed",
]);

export const campaigns = pgTable(
  "campaigns",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: text("type").notNull(),
    channel: text("channel").notNull().default("sms"),
    purpose: text("purpose").notNull().default("promotional"),
    status: campaignStatus("status").notNull().default("draft"),
    segmentId: uuid("segment_id").references(() => segments.id, { onDelete: "set null" }),
    body: text("body").notNull().default(""),
    /** null = send as soon as approved & queued. */
    scheduledAt: tsz("scheduled_at"),
    /** { every: number, unit: "week"|"month" } for recurring campaigns. */
    recurrence: jsonb("recurrence").$type<{ every: number; unit: "week" | "month" } | null>(),
    /** Days after sending during which a real transaction counts as a conversion. */
    conversionWindowDays: integer("conversion_window_days").notNull().default(7),
    integrationId: uuid("integration_id").references(() => integrations.id, { onDelete: "set null" }),
    approvedByUserId: text("approved_by_user_id"),
    approvedAt: tsz("approved_at"),
    /** Recipient count fixed at approval time. */
    recipientCount: integer("recipient_count").notNull().default(0),
    sendStartedAt: tsz("send_started_at"),
    sendCompletedAt: tsz("send_completed_at"),
    createdByUserId: text("created_by_user_id"),
    aiAssisted: boolean("ai_assisted").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("campaign_tenant_status_idx").on(t.tenantId, t.status, t.createdAt)],
);

export const recipientStatus = pgEnum("recipient_status", [
  "pending",
  "excluded",
  "queued",
  "submitted",
  "delivered",
  "failed",
  "rejected",
  "unknown",
]);

export const campaignRecipients = pgTable(
  "campaign_recipients",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    status: recipientStatus("status").notNull().default("pending"),
    /** Why a recipient was excluded: no_consent, suppressed, no_phone, invalid_placeholder... */
    exclusionReason: text("exclusion_reason"),
    messageId: uuid("message_id"),
    convertedTransactionId: uuid("converted_transaction_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("campaign_recipient_uq").on(t.campaignId, t.customerId),
    index("campaign_recipient_status_idx").on(t.tenantId, t.campaignId, t.status),
  ],
);

/** Message lifecycle states. "submitted" is NEVER reported as "delivered". */
export const messageStatus = pgEnum("message_status", [
  "queued",
  "submitted",
  "delivered",
  "failed",
  "rejected",
  "pending",
  "unknown",
]);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    direction: text("direction").notNull().default("outbound"),
    channel: text("channel").notNull().default("sms"),
    purpose: text("purpose").notNull().default("service"),
    toAddress: text("to_address").notNull(),
    fromAddress: text("from_address"),
    body: text("body").notNull(),
    /** Number of SMS segments (GSM-7/UCS-2 aware) for transparency; the provider bills the business. */
    segments: integer("segments").notNull().default(1),
    status: messageStatus("status").notNull().default("queued"),
    integrationId: uuid("integration_id").references(() => integrations.id, { onDelete: "set null" }),
    provider: text("provider"),
    providerMessageId: text("provider_message_id"),
    providerStatus: text("provider_status"),
    providerError: text("provider_error"),
    /** Provider-reported cost (informational; the business pays its provider directly). */
    providerCost: numeric("provider_cost", { precision: 12, scale: 4 }),
    campaignId: uuid("campaign_id").references(() => campaigns.id, { onDelete: "set null" }),
    workflowExecutionId: uuid("workflow_execution_id"),
    /** Idempotency key so a retried job never sends the same message twice. */
    idempotencyKey: text("idempotency_key").notNull(),
    attempts: integer("attempts").notNull().default(0),
    isTest: boolean("is_test").notNull().default(false),
    sentByUserId: text("sent_by_user_id"),
    queuedAt: tsz("queued_at").notNull().defaultNow(),
    submittedAt: tsz("submitted_at"),
    deliveredAt: tsz("delivered_at"),
    failedAt: tsz("failed_at"),
    lastStatusCheckAt: tsz("last_status_check_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("message_idempotency_uq").on(t.tenantId, t.idempotencyKey),
    index("message_tenant_created_idx").on(t.tenantId, t.createdAt),
    index("message_customer_idx").on(t.tenantId, t.customerId, t.createdAt),
    index("message_campaign_idx").on(t.tenantId, t.campaignId, t.status),
    index("message_provider_id_idx").on(t.integrationId, t.providerMessageId),
    index("message_status_idx").on(t.tenantId, t.status, t.submittedAt),
  ],
);

export const messageEvents = pgTable(
  "message_events",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    status: messageStatus("status").notNull(),
    providerStatus: text("provider_status"),
    detail: jsonb("detail").$type<Record<string, unknown>>(),
    /** "send" | "webhook" | "poll" | "system" */
    source: text("source").notNull(),
    occurredAt: tsz("occurred_at").notNull().defaultNow(),
  },
  (t) => [index("message_event_msg_idx").on(t.tenantId, t.messageId, t.occurredAt)],
);
