/**
 * Tenancy, membership, subscription and platform tables.
 *
 * `tenants`, `tenant_memberships`, `invitations` and `subscription_plans` are
 * read during membership resolution (before a tenant context exists) and are
 * therefore NOT under RLS. Access to them is mediated by
 * src/server/tenancy/*, which always filters by the authenticated user id.
 */
import { sql } from "drizzle-orm";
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
import { user } from "./auth";
import { createdAt, id, tsz, updatedAt } from "./_shared";

export const tenantStatus = pgEnum("tenant_status", ["active", "suspended", "closed"]);
export const memberRole = pgEnum("member_role", [
  "owner",
  "admin",
  "marketing_manager",
  "staff",
]);
export const memberStatus = pgEnum("member_status", ["active", "deactivated"]);
export const invitationStatus = pgEnum("invitation_status", [
  "pending",
  "accepted",
  "revoked",
  "expired",
]);
export const subscriptionStatus = pgEnum("subscription_status", [
  "trialing",
  "active",
  "past_due",
  "cancelled",
  "suspended",
]);

export const tenants = pgTable(
  "tenants",
  {
    id: id(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    status: tenantStatus("status").notNull().default("active"),
    onboardingCompletedAt: tsz("onboarding_completed_at"),
    suspendedReason: text("suspended_reason"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("tenants_slug_uq").on(t.slug)],
);

export const tenantMemberships = pgTable(
  "tenant_memberships",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: memberRole("role").notNull(),
    status: memberStatus("status").notNull().default("active"),
    /** Per-member permission overrides: { grant: Permission[], revoke: Permission[] } */
    permissionOverrides: jsonb("permission_overrides")
      .$type<{ grant: string[]; revoke: string[] }>()
      .notNull()
      .default({ grant: [], revoke: [] }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("membership_tenant_user_uq").on(t.tenantId, t.userId),
    index("membership_user_idx").on(t.userId),
  ],
);

export const invitations = pgTable(
  "invitations",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: memberRole("role").notNull(),
    /** SHA-256 of the invitation token; the raw token is only ever emailed/shown once. */
    tokenHash: text("token_hash").notNull(),
    status: invitationStatus("status").notNull().default("pending"),
    invitedByUserId: text("invited_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    expiresAt: tsz("expires_at").notNull(),
    acceptedAt: tsz("accepted_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("invitation_token_uq").on(t.tokenHash),
    index("invitation_tenant_idx").on(t.tenantId),
  ],
);

/** Users who may access the Sunleon platform administration area. */
export const platformAdmins = pgTable("platform_admins", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
  grantedBy: text("granted_by"),
});

export type PlanLimits = {
  maxCustomers: number | null;
  maxStaff: number | null;
  maxActiveAutomations: number | null;
  maxCampaignsPerMonth: number | null;
  advancedAnalytics: boolean;
  dataExport: boolean;
  integrations: boolean;
  supportLevel: "community" | "email" | "priority" | "dedicated";
};

export type AiAllowance = {
  enabled: boolean;
  monthlyTokenAllowance: number | null;
  monthlyRequestAllowance: number | null;
  dailyRequestLimit: number | null;
  features: string[];
};

export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    id: id(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    /** Price per billing interval in the plan's currency, as a decimal string. */
    price: numeric("price", { precision: 12, scale: 2 }).notNull().default("0"),
    currency: text("currency").notNull().default("USD"),
    interval: text("interval").notNull().default("month"),
    limits: jsonb("limits").$type<PlanLimits>().notNull(),
    aiAllowance: jsonb("ai_allowance").$type<AiAllowance>().notNull(),
    isPublic: boolean("is_public").notNull().default(true),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("plan_code_uq").on(t.code)],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id),
    status: subscriptionStatus("status").notNull().default("trialing"),
    currentPeriodStart: tsz("current_period_start").notNull(),
    currentPeriodEnd: tsz("current_period_end").notNull(),
    /** Billing provider abstraction: provider code + external ids. No provider is hardcoded. */
    billingProvider: text("billing_provider"),
    externalCustomerId: text("external_customer_id"),
    externalSubscriptionId: text("external_subscription_id"),
    /** Super-admin overrides applied on top of the plan (null = use plan). */
    limitOverrides: jsonb("limit_overrides").$type<Partial<PlanLimits>>(),
    aiAllowanceOverrides: jsonb("ai_allowance_overrides").$type<Partial<AiAllowance>>(),
    cancelAt: tsz("cancel_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("subscription_tenant_uq").on(t.tenantId)],
);

/** Global platform key/value settings managed by Super Admins. */
export const systemSettings = pgTable("system_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
  updatedBy: text("updated_by"),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    /** Null for platform-level events. */
    tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id"),
    actorType: text("actor_type").notNull().default("user"),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ipAddress: text("ip_address"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_tenant_created_idx").on(t.tenantId, t.createdAt),
    index("audit_action_idx").on(t.action),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    link: text("link"),
    readAt: tsz("read_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("notification_user_unread_idx")
      .on(t.tenantId, t.userId, t.createdAt)
      .where(sql`${t.readAt} is null`),
  ],
);
