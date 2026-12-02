import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { closeDbPools, getAdminDb, getDb, withTenant } from "@/db/client";
import { customers, integrations, campaigns, tenants } from "@/db/schema";

/**
 * Database-level tenant isolation. These tests connect as the runtime role
 * (customerloop_app), exactly like the web app and worker.
 */
let tenantA = "";
let tenantB = "";

beforeAll(async () => {
  const admin = getAdminDb();
  const [a] = await admin.insert(tenants).values({ name: "RLS A", slug: `rls-a-${Date.now()}` }).returning();
  const [b] = await admin.insert(tenants).values({ name: "RLS B", slug: `rls-b-${Date.now()}` }).returning();
  tenantA = a.id;
  tenantB = b.id;
  await admin.insert(customers).values([
    { tenantId: tenantA, fullName: "Ama A", phone: "+233200000001" },
    { tenantId: tenantB, fullName: "Kofi B", phone: "+233200000002" },
  ]);
  await admin.insert(integrations).values({
    tenantId: tenantB,
    provider: "arkesel",
    label: "B's Arkesel",
    encryptedCredentials: "v1:x:y:z",
    credentialHint: "••••zzzz",
    senderId: "BSHOP",
  });
  await admin.insert(campaigns).values({ tenantId: tenantB, name: "B promo", type: "promotion" });
});

afterAll(async () => {
  const admin = getAdminDb();
  await admin.delete(tenants).where(eq(tenants.id, tenantA));
  await admin.delete(tenants).where(eq(tenants.id, tenantB));
  await closeDbPools();
});

describe("row-level security", () => {
  it("Tenant A only sees its own customers", async () => {
    const rows = await withTenant(tenantA, (tx) => tx.select().from(customers));
    expect(rows.map((r) => r.fullName)).toEqual(["Ama A"]);
  });

  it("Tenant A cannot read Tenant B's customers even when filtering by B's tenant id", async () => {
    const rows = await withTenant(tenantA, (tx) =>
      tx.select().from(customers).where(eq(customers.tenantId, tenantB)),
    );
    expect(rows).toHaveLength(0);
  });

  it("Tenant A cannot read Tenant B's campaigns or API credentials", async () => {
    const [camps, creds] = await withTenant(tenantA, async (tx) => [
      await tx.select().from(campaigns),
      await tx.select().from(integrations),
    ]);
    expect(camps).toHaveLength(0);
    expect(creds).toHaveLength(0);
  });

  it("Tenant A cannot write rows into Tenant B (WITH CHECK)", async () => {
    await expect(
      withTenant(tenantA, (tx) => tx.insert(customers).values({ tenantId: tenantB, fullName: "Injected" })),
    ).rejects.toThrow();
  });

  it("Tenant A cannot update or delete Tenant B's rows", async () => {
    const updated = await withTenant(tenantA, (tx) =>
      tx.update(customers).set({ fullName: "Hijacked" }).where(eq(customers.tenantId, tenantB)).returning(),
    );
    const deleted = await withTenant(tenantA, (tx) =>
      tx.delete(customers).where(eq(customers.tenantId, tenantB)).returning(),
    );
    expect(updated).toHaveLength(0);
    expect(deleted).toHaveLength(0);
  });

  it("returns nothing when no tenant context is set", async () => {
    const rows = await getDb().select().from(customers);
    expect(rows).toHaveLength(0);
  });

  it("tenant context does not leak between transactions on pooled connections", async () => {
    await withTenant(tenantA, (tx) => tx.select().from(customers));
    const rows = await getDb().select().from(customers);
    expect(rows).toHaveLength(0);
  });

  it("rejects malformed tenant ids before touching the database", async () => {
    await expect(withTenant("not-a-uuid' or 1=1", async () => 1)).rejects.toThrow(/invalid tenant id/);
  });

  it("every tenant-owned table has RLS enabled (except documented exclusions)", async () => {
    const result = await getAdminDb().execute(sql`
      select c.table_name
      from information_schema.columns c
      join pg_tables p on p.tablename = c.table_name and p.schemaname = c.table_schema
      where c.table_schema = 'public' and c.column_name = 'tenant_id'
        and not p.rowsecurity
        and c.table_name not in ('tenant_memberships', 'invitations')
    `);
    expect(result.rows).toEqual([]);
  });

  it("the runtime role cannot write platform-managed tables", async () => {
    await expect(
      getDb().execute(sql`insert into platform_admins (user_id) values ('nobody')`),
    ).rejects.toMatchObject({ cause: { code: "42501" } }); // insufficient_privilege
  });
});
