/** Business profile, locations, custom fields and per-tenant settings. All tenant-owned (RLS). */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenancy";
import { createdAt, id, updatedAt } from "./_shared";

export const businessSize = pgEnum("business_size", ["solo", "small", "medium", "large", "enterprise"]);
export const channel = pgEnum("channel", ["sms", "email", "whatsapp"]);

export const businessProfiles = pgTable(
  "business_profiles",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    businessName: text("business_name").notNull(),
    email: text("email"),
    phone: text("phone"),
    /** ISO 3166-1 alpha-2 */
    country: text("country").notNull(),
    address: text("address"),
    website: text("website"),
    /** Industry code from the industry catalogue, or "custom". */
    industry: text("industry").notNull(),
    customIndustry: text("custom_industry"),
    size: businessSize("size").notNull().default("small"),
    /** IANA timezone, e.g. Africa/Accra */
    timezone: text("timezone").notNull(),
    /** ISO 4217 */
    currency: text("currency").notNull(),
    /** BCP 47 locale used for formatting, e.g. en-GH */
    locale: text("locale").notNull().default("en"),
    defaultChannel: channel("default_channel").notNull().default("sms"),
    logoUrl: text("logo_url"),
    description: text("description"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("business_profile_tenant_uq").on(t.tenantId)],
);

export const businessLocations = pgTable(
  "business_locations",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    address: text("address"),
    phone: text("phone"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("location_tenant_idx").on(t.tenantId)],
);

export type RetentionSettings = {
  /** Days without a purchase/visit after which a customer is "at risk". */
  atRiskAfterDays: number;
  /** Days without a purchase/visit after which a customer is "inactive". */
  inactiveAfterDays: number;
  /** Days since creation during which a customer is "new". */
  newCustomerDays: number;
  /** Lifetime value (in tenant currency) at or above which a customer is VIP. Null disables. */
  vipLifetimeValue: number | null;
  /** Purchases at or above which a customer is VIP. Null disables. */
  vipPurchaseCount: number | null;
  /** Interactions within this many days count as "engaged". */
  engagedWithinDays: number;
  /** A customer returning after being inactive stays "reactivated" for this many days. */
  reactivatedWindowDays: number;
};

export type MessagingSettings = {
  /** Local-time quiet hours during which promotional messages are not sent. */
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  /** Hour (0-23, tenant-local) at which occasion messages are sent. */
  occasionSendHour: number;
  /** Explicit, business-authorised fallback provider id. Null = never fall back. */
  fallbackIntegrationId: string | null;
  /** Append an opt-out instruction to promotional SMS. */
  appendOptOutText: boolean;
  optOutText: string;
};

export const tenantSettings = pgTable(
  "tenant_settings",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    retention: jsonb("retention").$type<RetentionSettings>().notNull(),
    messaging: jsonb("messaging").$type<MessagingSettings>().notNull(),
    /** Fields the business marks as required on customer forms. */
    requiredCustomerFields: jsonb("required_customer_fields").$type<string[]>().notNull().default([]),
    /** Extra access controls & minimisation for sensitive industries (e.g. healthcare). */
    sensitiveDataMode: boolean("sensitive_data_mode").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("tenant_settings_tenant_uq").on(t.tenantId)],
);

export const customFieldType = pgEnum("custom_field_type", [
  "text",
  "number",
  "date",
  "boolean",
  "select",
  "multi_select",
]);

export const customFieldDefinitions = pgTable(
  "custom_field_definitions",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    /** Stable machine key used in customers.custom_fields jsonb. */
    key: text("key").notNull(),
    label: text("label").notNull(),
    type: customFieldType("type").notNull(),
    options: jsonb("options").$type<string[]>(),
    isRequired: boolean("is_required").notNull().default(false),
    isSensitive: boolean("is_sensitive").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    /** Created from an industry template (vs. by the business). */
    fromTemplate: boolean("from_template").notNull().default(false),
    archived: boolean("archived").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("custom_field_tenant_key_uq").on(t.tenantId, t.key)],
);
