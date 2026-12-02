/**
 * Grant Sunleon platform-administrator access to an EXISTING user account.
 *
 *   npm run admin:create -- someone@example.com
 *
 * The user must first register normally at /register (so they have a
 * password-protected account). This script only runs with direct database
 * owner access, which is how the first administrator is created securely:
 * there is no self-service path to platform admin.
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { closeDbPools, getAdminDb } from "../src/db/client";
import { auditLogs, platformAdmins, user } from "../src/db/schema";

async function main() {
  const email = (process.argv[2] ?? process.env.PLATFORM_ADMIN_EMAIL ?? "").trim().toLowerCase();
  if (!email) throw new Error("Usage: npm run admin:create -- <email>");
  const db = getAdminDb();
  const [u] = await db.select().from(user).where(eq(user.email, email)).limit(1);
  if (!u) throw new Error(`No user with email ${email}. Register at /register first.`);
  await db.insert(platformAdmins).values({ userId: u.id, grantedBy: "cli" }).onConflictDoNothing();
  await db.insert(auditLogs).values({
    tenantId: null,
    actorUserId: null,
    actorType: "system",
    action: "platform_admin.granted",
    entityType: "user",
    entityId: u.id,
    metadata: { via: "cli" },
  });
  process.stdout.write(`Platform admin access granted to ${email}.\n`);
  await closeDbPools();
}

main().catch(async (err: unknown) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  await closeDbPools();
  process.exit(1);
});
