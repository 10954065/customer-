import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { getDb, type Tx } from "@/db/client";
import {
  businessProfiles,
  customFieldDefinitions,
  segments,
  subscriptionPlans,
  subscriptions,
  tags,
  tenantMemberships,
  tenantSettings,
  tenants,
  type MessagingSettings,
  type RetentionSettings,
} from "@/db/schema";
import { industryTemplate } from "@/lib/industries";
import { normalizePhone } from "@/lib/phone";
import { suggestedDefaultsFor } from "@/lib/reference-data";
import { systemSegmentPresets } from "@/lib/segments/rules";
import type { OnboardingData } from "@/lib/validation/onboarding";
import { recordAudit } from "@/server/audit";
import { UserError } from "@/server/actions";

const TRIAL_DAYS = 14;

export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || "workspace";
}

export function defaultRetentionSettings(industry: string): RetentionSettings {
  const t = industryTemplate(industry);
  return {
    atRiskAfterDays: t.atRiskAfterDays,
    inactiveAfterDays: t.inactiveAfterDays,
    newCustomerDays: 30,
    vipLifetimeValue: null,
    vipPurchaseCount: 10,
    engagedWithinDays: 14,
    reactivatedWindowDays: 30,
  };
}

export function defaultMessagingSettings(): MessagingSettings {
  return {
    quietHoursStart: "20:00",
    quietHoursEnd: "08:00",
    occasionSendHour: 9,
    fallbackIntegrationId: null,
    appendOptOutText: true,
    optOutText: "Reply STOP to opt out.",
  };
}

async function uniqueSlug(tx: Tx, name: string): Promise<string> {
  const base = slugify(name);
  for (let i = 0; i < 20; i++) {
    const candidate = i === 0 ? base : `${base}-${Math.random().toString(36).slice(2, 7)}`;
    const existing = await tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, candidate)).limit(1);
    if (existing.length === 0) return candidate;
  }
  throw new UserError("Could not allocate a workspace address. Please try again.");
}

/**
 * Create a new business workspace owned by `userId`, seeded from the chosen
 * industry template. Everything happens in one transaction; tenant-owned rows
 * are inserted under the new tenant's RLS context.
 */
export async function createWorkspace(userId: string, input: OnboardingData): Promise<{ tenantId: string }> {
  const phone = normalizePhone(input.phone, input.country);
  if (!phone.ok) throw new UserError(`Business phone: ${phone.error}`);
  const template = industryTemplate(input.industry);
  const locale = suggestedDefaultsFor(input.country).locale;

  return getDb().transaction(async (tx) => {
    const [plan] = await tx
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.isActive, true))
      .orderBy(asc(subscriptionPlans.sortOrder))
      .limit(1);
    if (!plan) throw new UserError("Subscription plans are not configured yet. Please contact support.");

    const [tenant] = await tx
      .insert(tenants)
      .values({ name: input.businessName, slug: await uniqueSlug(tx, input.businessName), onboardingCompletedAt: new Date() })
      .returning();

    await tx.insert(tenantMemberships).values({ tenantId: tenant.id, userId, role: "owner" });

    // Bind RLS context to the new tenant for the rest of this transaction.
    await tx.execute(sql`select set_config('app.tenant_id', ${tenant.id}, true)`);

    await tx.insert(businessProfiles).values({
      tenantId: tenant.id,
      businessName: input.businessName,
      email: input.email,
      phone: phone.e164,
      country: input.country,
      address: input.address,
      website: input.website,
      industry: input.industry,
      customIndustry: input.customIndustry,
      size: input.size,
      timezone: input.timezone,
      currency: input.currency,
      locale,
      defaultChannel: input.defaultChannel,
      description: input.description,
    });

    const retention = defaultRetentionSettings(input.industry);
    await tx.insert(tenantSettings).values({
      tenantId: tenant.id,
      retention,
      messaging: defaultMessagingSettings(),
      sensitiveDataMode: template.sensitive ?? false,
    });

    if (template.fields.length > 0) {
      await tx.insert(customFieldDefinitions).values(
        template.fields.map((f, i) => ({
          tenantId: tenant.id,
          key: f.key,
          label: f.label,
          type: f.type,
          options: f.options ?? null,
          isSensitive: f.isSensitive ?? false,
          sortOrder: i,
          fromTemplate: true,
        })),
      );
    }

    if (template.tags.length > 0) {
      await tx.insert(tags).values(template.tags.map((name) => ({ tenantId: tenant.id, name })));
    }

    const presets = systemSegmentPresets({ inactiveAfterDays: retention.inactiveAfterDays, highValueThreshold: 1000 });
    await tx.insert(segments).values(
      presets.map((p) => ({
        tenantId: tenant.id,
        name: p.name,
        description: p.description,
        rules: p.rules,
        isSystem: true,
        createdByUserId: userId,
      })),
    );

    const now = new Date();
    await tx.insert(subscriptions).values({
      tenantId: tenant.id,
      planId: plan.id,
      status: "trialing",
      currentPeriodStart: now,
      currentPeriodEnd: new Date(now.getTime() + TRIAL_DAYS * 86_400_000),
    });

    await recordAudit(tx, {
      tenantId: tenant.id,
      actorUserId: userId,
      action: "workspace.created",
      entityType: "tenant",
      entityId: tenant.id,
      metadata: { industry: input.industry, country: input.country },
    });

    return { tenantId: tenant.id };
  });
}
