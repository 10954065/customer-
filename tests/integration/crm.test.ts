import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDbPools, withTenant } from "@/db/client";
import { consentRecords, customers, domainEvents, segmentMemberships, suppressionRecords } from "@/db/schema";
import { customerInputSchema } from "@/lib/validation/customer";
import { and, cond, evaluateGroup, or } from "@/lib/segments/rules";
import { createCustomer, DuplicateCustomerError, updateCustomer } from "@/server/customers/service";
import { recordTransaction } from "@/server/customers/transactions";
import { createSegment, previewSegment } from "@/server/segments/service";
import { findDuplicateGroups, mergeCustomers } from "@/server/customers/merge";
import { transactions } from "@/db/schema";
import { createTestWorkspace, destroyTestWorkspace } from "../support/fixtures";

let ws: Awaited<ReturnType<typeof createTestWorkspace>>;
const input = (over: Record<string, unknown> = {}) =>
  customerInputSchema.parse({ firstName: "Ama", lastName: "Mensah", phone: "024 412 3456", ...over });

beforeAll(async () => {
  ws = await createTestWorkspace();
});
afterAll(async () => {
  await destroyTestWorkspace(ws);
  await closeDbPools();
});

describe("customer management", () => {
  let customerId = "";

  it("normalises phone numbers to E.164 using the business country", async () => {
    const res = await withTenant(ws.tenantId, (tx) => createCustomer(tx, ws.actor, input()));
    customerId = res.id;
    const [row] = await withTenant(ws.tenantId, (tx) => tx.select().from(customers).where(eq(customers.id, res.id)));
    expect(row.phone).toBe("+233244123456");
    expect(row.fullName).toBe("Ama Mensah");
    expect(row.health).toBe("new");
  });

  it("detects duplicates by phone (in any format) and email", async () => {
    await expect(
      withTenant(ws.tenantId, (tx) => createCustomer(tx, ws.actor, input({ firstName: "Other", phone: "+233 24 412 3456" }))),
    ).rejects.toBeInstanceOf(DuplicateCustomerError);
  });

  it("rejects invalid phone numbers instead of silently storing them", async () => {
    await expect(
      withTenant(ws.tenantId, (tx) => createCustomer(tx, ws.actor, input({ phone: "12345", email: "x@example.com" }))),
    ).rejects.toThrow(/phone/i);
  });

  it("writes a customer.created event to the outbox in the same transaction", async () => {
    const events = await withTenant(ws.tenantId, (tx) =>
      tx.select().from(domainEvents).where(eq(domainEvents.customerId, customerId)),
    );
    expect(events.map((e) => e.type)).toContain("customer.created");
  });

  it("records consent in the ledger and suppresses withdrawn numbers", async () => {
    await withTenant(ws.tenantId, (tx) =>
      updateCustomer(tx, ws.actor, customerId, input({ smsMarketingConsent: "withdrawn" })),
    );
    const [ledger, suppressed] = await withTenant(ws.tenantId, async (tx) => [
      await tx.select().from(consentRecords).where(eq(consentRecords.customerId, customerId)),
      await tx.select().from(suppressionRecords),
    ]);
    expect(ledger.at(-1)?.status).toBe("withdrawn");
    expect(suppressed.map((s) => s.address)).toContain("+233244123456");
  });

  it("calculates value and health from real transactions only", async () => {
    await withTenant(ws.tenantId, async (tx) => {
      await recordTransaction(tx, ws.actor, { customerId, amount: 150, occurredAt: new Date(Date.now() - 100 * 86_400_000) });
      await recordTransaction(tx, ws.actor, { customerId, amount: 50, occurredAt: new Date(Date.now() - 2 * 86_400_000) });
    });
    const [row] = await withTenant(ws.tenantId, (tx) => tx.select().from(customers).where(eq(customers.id, customerId)));
    expect(row.totalPurchases).toBe(2);
    expect(Number(row.totalValue)).toBe(200);
    expect(row.health).toBe("reactivated"); // returned after a 98-day gap (> retail inactivity 90)
    expect(row.healthReason).toMatch(/gap/);
  });

  it("is idempotent for imported transactions with an external id", async () => {
    const a = await withTenant(ws.tenantId, (tx) =>
      recordTransaction(tx, ws.actor, { customerId, amount: 10, occurredAt: new Date(), externalId: "pos-1", source: "import" }),
    );
    const b = await withTenant(ws.tenantId, (tx) =>
      recordTransaction(tx, ws.actor, { customerId, amount: 10, occurredAt: new Date(), externalId: "pos-1", source: "import" }),
    );
    expect(b.duplicate).toBe(true);
    expect(b.id).toBe(a.id);
  });

  it("rejects line items that don't add up to the amount", async () => {
    await expect(
      withTenant(ws.tenantId, (tx) =>
        recordTransaction(tx, ws.actor, {
          customerId,
          amount: 100,
          occurredAt: new Date(),
          items: [{ description: "Dress", quantity: 1, unitPrice: 80 }],
        }),
      ),
    ).rejects.toThrow(/add up/);
  });
});

describe("segment engine", () => {
  it("SQL compilation agrees with the in-memory evaluator", async () => {
    const rules = or(and(cond("total_value", "gte", 100), cond("country", "eq", "GH")), cond("tag", "eq", "missing-tag"));
    const created = await withTenant(ws.tenantId, async (tx) => {
      const b = await createCustomer(tx, ws.actor, input({ firstName: "Kofi", phone: "0201112222", email: "kofi@example.com" }));
      return b;
    });
    const preview = await withTenant(ws.tenantId, (tx) => previewSegment(tx, rules, "Africa/Accra"));
    const all = await withTenant(ws.tenantId, (tx) => tx.select().from(customers).where(eq(customers.lifecycle, "active")));
    const expected = all.filter((c) =>
      evaluateGroup(
        rules,
        {
          createdAt: c.createdAt,
          lastPurchaseAt: c.lastPurchaseAt,
          lastInteractionAt: c.lastInteractionAt,
          totalPurchases: c.totalPurchases,
          totalValue: Number(c.totalValue),
          purchaseFrequencyDays: c.purchaseFrequencyDays === null ? null : Number(c.purchaseFrequencyDays),
          health: c.health,
          tags: [],
          birthMonth: c.birthMonth,
          birthDay: c.birthDay,
          country: c.country,
          source: c.source,
          category: c.category,
          appointmentCount: 0,
          smsMarketingConsent: c.smsMarketingConsent,
          customFields: c.customFields,
        },
        new Date(),
        "Africa/Accra",
      ),
    );
    expect(preview.count).toBe(expected.length);
    expect(preview.sample.map((s) => s.id)).not.toContain(created.id); // Kofi has no purchases
  });

  it("materialises membership and treats rule values as data, not SQL", async () => {
    const seg = await withTenant(ws.tenantId, (tx) =>
      createSegment(tx, ws.actor, { name: "Injection test", rules: and(cond("source", "eq", "x'); drop table customers; --")) }, "Africa/Accra"),
    );
    const members = await withTenant(ws.tenantId, (tx) =>
      tx.select().from(segmentMemberships).where(eq(segmentMemberships.segmentId, seg.id)),
    );
    expect(members).toHaveLength(0);
    const stillThere = await withTenant(ws.tenantId, (tx) => tx.select().from(customers));
    expect(stillThere.length).toBeGreaterThan(0);
  });
});

describe("duplicate merge", () => {
  it("moves activity to the kept record and tombstones the duplicate", async () => {
    const [a, b] = await withTenant(ws.tenantId, async (tx) => [
      await createCustomer(tx, ws.actor, input({ firstName: "Efua", phone: "0277000111" })),
      await createCustomer(tx, ws.actor, input({ firstName: "Efua M", phone: "0277000111", email: "efua@example.com", allowDuplicate: true })),
    ]);
    await withTenant(ws.tenantId, (tx) => recordTransaction(tx, ws.actor, { customerId: b.id, amount: 80, occurredAt: new Date() }));
    const groups = await withTenant(ws.tenantId, (tx) => findDuplicateGroups(tx));
    expect(groups.some((g) => g.customers.some((c) => c.id === a.id))).toBe(true);

    await withTenant(ws.tenantId, (tx) => mergeCustomers(tx, ws.actor, a.id, b.id));
    const [kept, gone, txns] = await withTenant(ws.tenantId, async (tx) => [
      (await tx.select().from(customers).where(eq(customers.id, a.id)))[0],
      (await tx.select().from(customers).where(eq(customers.id, b.id)))[0],
      await tx.select().from(transactions).where(eq(transactions.customerId, a.id)),
    ] as const);
    expect(gone.lifecycle).toBe("merged");
    expect(gone.mergedIntoId).toBe(a.id);
    expect(kept.email).toBe("efua@example.com");
    expect(txns).toHaveLength(1);
    expect(kept.totalPurchases).toBe(1);
  });
});
