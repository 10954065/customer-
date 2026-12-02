import "server-only";
import type { Tx } from "@/db/client";
import { businessProfiles, tenantSettings, type MessagingSettings, type RetentionSettings } from "@/db/schema";
import { defaultMessagingSettings, defaultRetentionSettings } from "@/server/tenancy/onboarding";

export type TenantConfig = {
  retention: RetentionSettings;
  messaging: MessagingSettings;
  requiredCustomerFields: string[];
  sensitiveDataMode: boolean;
  timezone: string;
  currency: string;
  country: string;
  locale: string;
  businessName: string;
  industry: string;
};

/** Load the current tenant's configuration (inside a withTenant transaction). */
export async function getTenantConfig(tx: Tx): Promise<TenantConfig> {
  const [settings] = await tx.select().from(tenantSettings).limit(1);
  const [profile] = await tx.select().from(businessProfiles).limit(1);
  if (!profile) throw new Error("Business profile missing for tenant");
  return {
    retention: settings?.retention ?? defaultRetentionSettings(profile.industry),
    messaging: { ...defaultMessagingSettings(), ...(settings?.messaging ?? {}) },
    requiredCustomerFields: settings?.requiredCustomerFields ?? [],
    sensitiveDataMode: settings?.sensitiveDataMode ?? false,
    timezone: profile.timezone,
    currency: profile.currency,
    country: profile.country,
    locale: profile.locale,
    businessName: profile.businessName,
    industry: profile.industry,
  };
}
