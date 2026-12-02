import "server-only";
import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { Tx } from "@/db/client";
import {
  customerEvents,
  customerNotes,
  customerTags,
  customFieldDefinitions,
  customers,
  tags,
} from "@/db/schema";
import { normalizePhone } from "@/lib/phone";
import { displayName, type CustomerData } from "@/lib/validation/customer";
import { UserError } from "@/server/actions";
import { recordAudit } from "@/server/audit";
import { assertWithinLimit } from "@/server/billing/limits";
import { recordConsent } from "@/server/consent/service";
import { emitEvent } from "@/server/events/outbox";
import { getTenantConfig } from "@/server/settings/tenant-settings";
import { isActiveMember } from "@/server/team/query";
import { recomputeCustomer } from "./aggregates";

export type Actor = { tenantId: string; userId: string };

export class DuplicateCustomerError extends UserError {
  constructor(public readonly existingId: string, public readonly existingName: string) {
    super(`A customer with this phone number or email already exists: ${existingName}.`);
    this.name = "DuplicateCustomerError";
  }
}

/** Validate custom field values against the tenant's definitions; unknown keys are dropped. */
export async function sanitizeCustomFields(tx: Tx, values: Record<string, unknown>): Promise<Record<string, unknown>> {
  const defs = await tx.select().from(customFieldDefinitions).where(eq(customFieldDefinitions.archived, false));
  const out: Record<string, unknown> = {};
  for (const def of defs) {
    const raw = values[def.key];
    if (raw === undefined || raw === null || raw === "") {
      if (def.isRequired) throw new UserError(`${def.label} is required.`);
      continue;
    }
    switch (def.type) {
      case "number": {
        const n = Number(raw);
        if (!Number.isFinite(n)) throw new UserError(`${def.label} must be a number.`);
        out[def.key] = n;
        break;
      }
      case "boolean":
        out[def.key] = raw === true || raw === "true" || raw === "yes" || raw === "1";
        break;
      case "date": {
        const s = String(raw);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new UserError(`${def.label} must be a date (YYYY-MM-DD).`);
        out[def.key] = s;
        break;
      }
      case "select": {
        const s = String(raw).slice(0, 200);
        if (def.options && def.options.length > 0 && !def.options.includes(s)) {
          throw new UserError(`${def.label} must be one of: ${def.options.join(", ")}.`);
        }
        out[def.key] = s;
        break;
      }
      case "multi_select": {
        const arr = (Array.isArray(raw) ? raw : String(raw).split(",")).map((v) => String(v).trim()).filter(Boolean);
        out[def.key] = arr.slice(0, 50);
        break;
      }
      default:
        out[def.key] = String(raw).slice(0, 2000);
    }
  }
  return out;
}

export async function findDuplicate(
  tx: Tx,
  phone: string | null,
  email: string | null,
  excludeId?: string,
): Promise<{ id: string; fullName: string } | null> {
  const conds = [];
  if (phone) conds.push(eq(customers.phone, phone));
  if (email) conds.push(sql`lower(${customers.email}) = ${email.toLowerCase()}`);
  if (conds.length === 0) return null;
  const [row] = await tx
    .select({ id: customers.id, fullName: customers.fullName })
    .from(customers)
    .where(and(or(...conds), eq(customers.lifecycle, "active"), excludeId ? ne(customers.id, excludeId) : undefined))
    .limit(1);
  return row ?? null;
}

/** Ensure tags exist (case-insensitive) and return their ids. */
export async function upsertTags(tx: Tx, tenantId: string, names: string[]): Promise<string[]> {
  const unique = [...new Map(names.map((n) => [n.trim().toLowerCase(), n.trim()])).values()].filter(Boolean);
  if (unique.length === 0) return [];
  await tx
    .insert(tags)
    .values(unique.map((name) => ({ tenantId, name })))
    .onConflictDoNothing();
  const rows = await tx
    .select({ id: tags.id })
    .from(tags)
    .where(inArray(sql`lower(${tags.name})`, unique.map((n) => n.toLowerCase())));
  return rows.map((r) => r.id);
}

export async function setCustomerTags(tx: Tx, tenantId: string, customerId: string, names: string[]): Promise<void> {
  const ids = await upsertTags(tx, tenantId, names);
  await tx.delete(customerTags).where(eq(customerTags.customerId, customerId));
  if (ids.length > 0) {
    await tx.insert(customerTags).values(ids.map((tagId) => ({ tenantId, customerId, tagId }))).onConflictDoNothing();
  }
}

async function assertAssignee(tx: Tx, tenantId: string, userId: string | null | undefined): Promise<void> {
  if (userId && !(await isActiveMember(tx, tenantId, userId))) {
    throw new UserError("The selected team member is not part of this workspace.");
  }
}

function normalizeContact(data: CustomerData, defaultCountry: string): { phone: string | null } {
  if (!data.phone) return { phone: null };
  const result = normalizePhone(data.phone, data.country ?? defaultCountry);
  if (!result.ok) throw new UserError(`Phone number: ${result.error}.`);
  return { phone: result.e164 };
}

export async function createCustomer(
  tx: Tx,
  actor: Actor,
  data: CustomerData,
  opts: { source?: string; skipLimitCheck?: boolean } = {},
): Promise<{ id: string }> {
  const config = await getTenantConfig(tx);
  if (!opts.skipLimitCheck) await assertWithinLimit(tx, actor.tenantId, "customers");
  await assertAssignee(tx, actor.tenantId, data.assignedToUserId);
  const { phone } = normalizeContact(data, config.country);

  if (!data.allowDuplicate) {
    const dup = await findDuplicate(tx, phone, data.email);
    if (dup) throw new DuplicateCustomerError(dup.id, dup.fullName);
  }

  const customFields = await sanitizeCustomFields(tx, data.customFields);
  const [created] = await tx
    .insert(customers)
    .values({
      tenantId: actor.tenantId,
      firstName: data.firstName,
      lastName: data.lastName,
      fullName: displayName(data),
      phone,
      email: data.email,
      country: data.country ?? config.country,
      birthMonth: data.birthMonth ?? null,
      birthDay: data.birthDay ?? null,
      birthYear: data.birthYear ?? null,
      category: data.category,
      source: data.source ?? opts.source ?? null,
      assignedToUserId: data.assignedToUserId,
      customFields,
      createdByUserId: actor.userId,
    })
    .returning({ id: customers.id });

  if (data.tags.length > 0) await setCustomerTags(tx, actor.tenantId, created.id, data.tags);
  if (data.smsMarketingConsent !== "unknown") {
    await recordConsent(tx, {
      tenantId: actor.tenantId,
      customerId: created.id,
      channel: "sms",
      purpose: "marketing",
      status: data.smsMarketingConsent,
      source: opts.source === "import" ? "import" : "staff",
      actorUserId: actor.userId,
    });
  }
  if (data.note) {
    await tx.insert(customerNotes).values({ tenantId: actor.tenantId, customerId: created.id, authorUserId: actor.userId, body: data.note });
  }
  await tx.insert(customerEvents).values({
    tenantId: actor.tenantId,
    customerId: created.id,
    kind: "created",
    summary: opts.source === "import" ? "Customer imported" : "Customer added",
    actorUserId: actor.userId,
  });
  await recomputeCustomer(tx, actor.tenantId, created.id, config.retention);
  await emitEvent(tx, { tenantId: actor.tenantId, type: "customer.created", customerId: created.id });
  return created;
}

export async function updateCustomer(tx: Tx, actor: Actor, customerId: string, data: CustomerData): Promise<void> {
  const config = await getTenantConfig(tx);
  const [existing] = await tx.select().from(customers).where(eq(customers.id, customerId)).limit(1);
  if (!existing || existing.lifecycle !== "active") throw new UserError("Customer not found.");
  await assertAssignee(tx, actor.tenantId, data.assignedToUserId);
  const { phone } = normalizeContact(data, config.country);
  if (!data.allowDuplicate) {
    const dup = await findDuplicate(tx, phone, data.email, customerId);
    if (dup) throw new DuplicateCustomerError(dup.id, dup.fullName);
  }
  const customFields = await sanitizeCustomFields(tx, { ...existing.customFields, ...data.customFields });
  await tx
    .update(customers)
    .set({
      firstName: data.firstName,
      lastName: data.lastName,
      fullName: displayName(data),
      phone,
      email: data.email,
      country: data.country ?? existing.country,
      birthMonth: data.birthMonth ?? null,
      birthDay: data.birthDay ?? null,
      birthYear: data.birthYear ?? null,
      category: data.category,
      source: data.source,
      assignedToUserId: data.assignedToUserId,
      customFields,
    })
    .where(eq(customers.id, customerId));
  await setCustomerTags(tx, actor.tenantId, customerId, data.tags);
  if (data.smsMarketingConsent !== existing.smsMarketingConsent) {
    await recordConsent(tx, {
      tenantId: actor.tenantId,
      customerId,
      channel: "sms",
      purpose: "marketing",
      status: data.smsMarketingConsent,
      source: "staff",
      actorUserId: actor.userId,
    });
  }
  await tx.insert(customerEvents).values({
    tenantId: actor.tenantId,
    customerId,
    kind: "updated",
    summary: "Customer details updated",
    actorUserId: actor.userId,
  });
  await emitEvent(tx, { tenantId: actor.tenantId, type: "customer.updated", customerId });
}

/** Archive (soft-delete). Activity history is preserved; archived customers receive no messages. */
export async function archiveCustomer(tx: Tx, actor: Actor, customerId: string): Promise<void> {
  const [row] = await tx
    .update(customers)
    .set({ lifecycle: "archived" })
    .where(and(eq(customers.id, customerId), eq(customers.lifecycle, "active")))
    .returning({ id: customers.id, name: customers.fullName });
  if (!row) throw new UserError("Customer not found.");
  await recordAudit(tx, {
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action: "customer.archived",
    entityType: "customer",
    entityId: customerId,
  });
}

export async function addNote(tx: Tx, actor: Actor, customerId: string, body: string): Promise<void> {
  await assertCustomer(tx, customerId);
  await tx.insert(customerNotes).values({ tenantId: actor.tenantId, customerId, authorUserId: actor.userId, body });
  await tx.insert(customerEvents).values({
    tenantId: actor.tenantId,
    customerId,
    kind: "note",
    summary: body.length > 140 ? `${body.slice(0, 137)}…` : body,
    actorUserId: actor.userId,
  });
}

export async function logInteraction(
  tx: Tx,
  actor: Actor,
  args: { customerId: string; interactionType: string; summary: string; occurredAt?: Date },
): Promise<void> {
  await assertCustomer(tx, args.customerId);
  const occurredAt = args.occurredAt ?? new Date();
  await tx.insert(customerEvents).values({
    tenantId: actor.tenantId,
    customerId: args.customerId,
    kind: "interaction",
    interactionType: args.interactionType,
    summary: args.summary,
    countsAsInteraction: true,
    actorUserId: actor.userId,
    occurredAt,
  });
  await tx
    .update(customers)
    .set({ lastInteractionAt: sql`greatest(coalesce(${customers.lastInteractionAt}, ${occurredAt}), ${occurredAt})` })
    .where(eq(customers.id, args.customerId));
  const config = await getTenantConfig(tx);
  await recomputeCustomer(tx, actor.tenantId, args.customerId, config.retention);
}

export async function setHealthOverride(tx: Tx, actor: Actor, customerId: string, status: string | null): Promise<void> {
  await assertCustomer(tx, customerId);
  await tx
    .update(customers)
    .set({ healthOverride: status as (typeof customers.$inferInsert)["healthOverride"] })
    .where(eq(customers.id, customerId));
  await tx.insert(customerEvents).values({
    tenantId: actor.tenantId,
    customerId,
    kind: "status_override",
    summary: status ? `Status manually set to ${status.replace("_", " ")}` : "Manual status override removed",
    actorUserId: actor.userId,
  });
}

async function assertCustomer(tx: Tx, customerId: string): Promise<void> {
  const [row] = await tx.select({ id: customers.id }).from(customers).where(eq(customers.id, customerId)).limit(1);
  if (!row) throw new UserError("Customer not found.");
}
