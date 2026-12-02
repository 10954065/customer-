import "server-only";
import { and, asc, eq } from "drizzle-orm";
import type { DbOrTx } from "@/db/client";
import { tenantMemberships, user } from "@/db/schema";

/** Active members of a tenant (memberships are not under RLS, so always filter by tenant id). */
export async function listActiveMembers(db: DbOrTx, tenantId: string) {
  return db
    .select({ userId: user.id, name: user.name, email: user.email, role: tenantMemberships.role })
    .from(tenantMemberships)
    .innerJoin(user, eq(user.id, tenantMemberships.userId))
    .where(and(eq(tenantMemberships.tenantId, tenantId), eq(tenantMemberships.status, "active")))
    .orderBy(asc(user.name));
}

export async function isActiveMember(db: DbOrTx, tenantId: string, userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: tenantMemberships.id })
    .from(tenantMemberships)
    .where(
      and(eq(tenantMemberships.tenantId, tenantId), eq(tenantMemberships.userId, userId), eq(tenantMemberships.status, "active")),
    )
    .limit(1);
  return rows.length > 0;
}
