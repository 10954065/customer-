/**
 * Idempotent platform seed: subscription plans and AI model configuration.
 * Runs with the OWNER connection (DATABASE_ADMIN_URL).
 *
 *   npm run db:seed
 *
 * Plan prices below are PLACEHOLDERS for Sunleon to set in the Super Admin
 * area (Admin → Plans). They are not hardcoded anywhere else in the app.
 */
import "dotenv/config";
import { sql } from "drizzle-orm";
import { closeDbPools, getAdminDb } from "../src/db/client";
import { aiModelConfigurations, subscriptionPlans, type AiAllowance, type PlanLimits } from "../src/db/schema";

type PlanSeed = {
  code: string;
  name: string;
  description: string;
  price: string;
  sortOrder: number;
  limits: PlanLimits;
  aiAllowance: AiAllowance;
};

const ALL_AI_FEATURES = ["message_generation", "customer_insights", "campaign_assistance", "business_insights", "workflow_assistance"];

export const PLANS: PlanSeed[] = [
  {
    code: "starter",
    name: "Starter",
    description: "For small businesses getting organised.",
    price: "15.00",
    sortOrder: 1,
    limits: {
      maxCustomers: 1000,
      maxStaff: 3,
      maxActiveAutomations: 3,
      maxCampaignsPerMonth: 4,
      advancedAnalytics: false,
      dataExport: true,
      integrations: true,
      supportLevel: "email",
    },
    aiAllowance: {
      enabled: true,
      monthlyTokenAllowance: 200_000,
      monthlyRequestAllowance: 200,
      dailyRequestLimit: 30,
      features: ["message_generation"],
    },
  },
  {
    code: "growth",
    name: "Growth",
    description: "For growing teams running regular campaigns.",
    price: "39.00",
    sortOrder: 2,
    limits: {
      maxCustomers: 10_000,
      maxStaff: 10,
      maxActiveAutomations: 15,
      maxCampaignsPerMonth: 20,
      advancedAnalytics: true,
      dataExport: true,
      integrations: true,
      supportLevel: "email",
    },
    aiAllowance: {
      enabled: true,
      monthlyTokenAllowance: 1_000_000,
      monthlyRequestAllowance: 1000,
      dailyRequestLimit: 100,
      features: ["message_generation", "customer_insights", "campaign_assistance"],
    },
  },
  {
    code: "business",
    name: "Business",
    description: "For established businesses with multiple staff and branches.",
    price: "99.00",
    sortOrder: 3,
    limits: {
      maxCustomers: 50_000,
      maxStaff: 30,
      maxActiveAutomations: 50,
      maxCampaignsPerMonth: null,
      advancedAnalytics: true,
      dataExport: true,
      integrations: true,
      supportLevel: "priority",
    },
    aiAllowance: {
      enabled: true,
      monthlyTokenAllowance: 4_000_000,
      monthlyRequestAllowance: 4000,
      dailyRequestLimit: 400,
      features: ALL_AI_FEATURES,
    },
  },
  {
    code: "enterprise",
    name: "Enterprise",
    description: "Custom limits, onboarding and support. Contact Sunleon.",
    price: "0.00",
    sortOrder: 4,
    limits: {
      maxCustomers: null,
      maxStaff: null,
      maxActiveAutomations: null,
      maxCampaignsPerMonth: null,
      advancedAnalytics: true,
      dataExport: true,
      integrations: true,
      supportLevel: "dedicated",
    },
    aiAllowance: {
      enabled: true,
      monthlyTokenAllowance: null,
      monthlyRequestAllowance: null,
      dailyRequestLimit: null,
      features: ALL_AI_FEATURES,
    },
  },
];

async function main() {
  const db = getAdminDb();
  for (const plan of PLANS) {
    await db
      .insert(subscriptionPlans)
      .values({ ...plan, currency: "USD", interval: "month" })
      .onConflictDoNothing({ target: subscriptionPlans.code });
  }

  // Model registry. Pricing is intentionally left NULL: estimated cost is only
  // shown once a Super Admin enters verified per-token pricing.
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
  await db
    .insert(aiModelConfigurations)
    .values({ provider: "groq", model, isEnabled: true, notes: "Seeded from GROQ_MODEL. Set pricing in Admin → AI." })
    .onConflictDoNothing();

  const [{ count }] = (await db.execute(sql`select count(*)::int as count from subscription_plans`)).rows as { count: number }[];
  process.stdout.write(`Seed complete: ${count} subscription plans, AI model '${model}' registered.\n`);
  await closeDbPools();
}

main().catch(async (err: unknown) => {
  process.stderr.write(`Seed failed: ${err instanceof Error ? err.message : String(err)}\n`);
  await closeDbPools();
  process.exit(1);
});
