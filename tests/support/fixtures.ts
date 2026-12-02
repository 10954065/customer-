import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { tenants, user } from "@/db/schema";
import { createWorkspace } from "@/server/tenancy/onboarding";

/** Create a user + fully onboarded workspace for integration tests. */
export async function createTestWorkspace(opts: { name?: string; industry?: string; timezone?: string } = {}) {
  const admin = getAdminDb();
  const userId = `test_${randomUUID()}`;
  await admin.insert(user).values({ id: userId, name: "Test Owner", email: `${userId}@example.test`, emailVerified: true });
  const { tenantId } = await createWorkspace(userId, {
    businessName: opts.name ?? `Test Biz ${userId.slice(-6)}`,
    email: "owner@example.test",
    phone: "+233244123456",
    country: "GH",
    industry: opts.industry ?? "retail",
    size: "small",
    timezone: opts.timezone ?? "Africa/Accra",
    currency: "GHS",
    defaultChannel: "sms",
    address: undefined,
    website: undefined,
    customIndustry: undefined,
    description: undefined,
  });
  return { tenantId, userId, actor: { tenantId, userId } };
}

export async function destroyTestWorkspace(w: { tenantId: string; userId: string }) {
  const admin = getAdminDb();
  await admin.delete(tenants).where(eq(tenants.id, w.tenantId));
  await admin.delete(user).where(eq(user.id, w.userId));
}
