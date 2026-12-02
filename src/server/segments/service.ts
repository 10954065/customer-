import "server-only";
import { and, asc, count, desc, eq, notInArray } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { customers, segmentMemberships, segments } from "@/db/schema";
import { ruleGroupSchema, validateRuleComplexity, type SegmentRuleGroup } from "@/lib/segments/rules";
import { UserError } from "@/server/actions";
import { emitEvent } from "@/server/events/outbox";
import { compileGroup } from "./compile";
import { SEGMENT_MAX_MEMBERS, SEGMENT_PREVIEW_SAMPLE } from "./constants";

export function parseRules(raw: unknown): SegmentRuleGroup {
  const parsed = ruleGroupSchema.safeParse(raw);
  if (!parsed.success) throw new UserError("These segment rules are not valid.");
  const complexity = validateRuleComplexity(parsed.data);
  if (complexity) throw new UserError(complexity);
  return parsed.data;
}

function baseWhere(rules: SegmentRuleGroup, timeZone: string, now: Date) {
  return and(eq(customers.lifecycle, "active"), compileGroup(rules, { now, timeZone }));
}

export async function listSegments(tx: Tx) {
  return tx.select().from(segments).orderBy(desc(segments.isSystem), asc(segments.name));
}

export async function getSegment(tx: Tx, id: string) {
  const [row] = await tx.select().from(segments).where(eq(segments.id, id)).limit(1);
  return row ?? null;
}

/** Live preview: count + small sample, without saving. */
export async function previewSegment(tx: Tx, rawRules: unknown, timeZone: string, now = new Date()) {
  const rules = parseRules(rawRules);
  const where = baseWhere(rules, timeZone, now);
  const [{ n }] = await tx.select({ n: count() }).from(customers).where(where);
  const sample = await tx
    .select({ id: customers.id, fullName: customers.fullName, phone: customers.phone })
    .from(customers)
    .where(where)
    .orderBy(asc(customers.fullName))
    .limit(SEGMENT_PREVIEW_SAMPLE);
  return { count: n, sample };
}

/**
 * Materialise segment membership. New members are inserted (emitting
 * segment.entered for automations), departed members are removed.
 */
export async function refreshSegment(
  tx: Tx,
  tenantId: string,
  segmentId: string,
  timeZone: string,
  now = new Date(),
  opts: { emitEntered?: boolean } = {},
): Promise<{ members: number; added: number; removed: number }> {
  const segment = await getSegment(tx, segmentId);
  if (!segment) throw new UserError("Segment not found.");
  const rules = parseRules(segment.rules);
  const matching = await tx
    .select({ id: customers.id })
    .from(customers)
    .where(baseWhere(rules, timeZone, now))
    .limit(SEGMENT_MAX_MEMBERS);
  const ids = matching.map((m) => m.id);

  const removed = await tx
    .delete(segmentMemberships)
    .where(
      and(
        eq(segmentMemberships.segmentId, segmentId),
        ids.length ? notInArray(segmentMemberships.customerId, ids) : undefined,
      ),
    )
    .returning({ customerId: segmentMemberships.customerId });

  let added: { customerId: string }[] = [];
  for (let i = 0; i < ids.length; i += 1000) {
    const chunk = ids.slice(i, i + 1000);
    const rows = await tx
      .insert(segmentMemberships)
      .values(chunk.map((customerId) => ({ tenantId, segmentId, customerId })))
      .onConflictDoNothing()
      .returning({ customerId: segmentMemberships.customerId });
    added = added.concat(rows);
  }

  await tx
    .update(segments)
    .set({ memberCount: ids.length, lastEvaluatedAt: now })
    .where(eq(segments.id, segmentId));

  if (opts.emitEntered !== false) {
    for (const a of added) {
      await emitEvent(tx, { tenantId, type: "segment.entered", customerId: a.customerId, payload: { segmentId } });
    }
  }
  return { members: ids.length, added: added.length, removed: removed.length };
}

export async function createSegment(
  tx: Tx,
  actor: { tenantId: string; userId: string },
  input: { name: string; description?: string | null; rules: unknown },
  timeZone: string,
): Promise<{ id: string }> {
  const rules = parseRules(input.rules);
  const [row] = await tx
    .insert(segments)
    .values({
      tenantId: actor.tenantId,
      name: input.name,
      description: input.description ?? null,
      rules,
      createdByUserId: actor.userId,
    })
    .returning({ id: segments.id });
  // Initial materialisation does not fire "entered" automations for existing members.
  await refreshSegment(tx, actor.tenantId, row.id, timeZone, new Date(), { emitEntered: false });
  return row;
}

export async function updateSegment(
  tx: Tx,
  tenantId: string,
  id: string,
  input: { name: string; description?: string | null; rules: unknown },
  timeZone: string,
): Promise<void> {
  const rules = parseRules(input.rules);
  const [row] = await tx
    .update(segments)
    .set({ name: input.name, description: input.description ?? null, rules })
    .where(eq(segments.id, id))
    .returning({ id: segments.id });
  if (!row) throw new UserError("Segment not found.");
  await refreshSegment(tx, tenantId, id, timeZone, new Date(), { emitEntered: false });
}

export async function deleteSegment(tx: Tx, id: string): Promise<void> {
  await tx.delete(segments).where(eq(segments.id, id));
}

/** Refresh every segment for a tenant (worker, after data changes / nightly). */
export async function refreshAllSegments(tx: Tx, tenantId: string, timeZone: string, now = new Date()) {
  const all = await tx.select({ id: segments.id }).from(segments);
  let changed = 0;
  for (const s of all) {
    const r = await refreshSegment(tx, tenantId, s.id, timeZone, now);
    changed += r.added + r.removed;
  }
  return { segments: all.length, changed };
}

export async function segmentMemberCount(tx: Tx, segmentId: string): Promise<number> {
  const [{ n }] = await tx.select({ n: count() }).from(segmentMemberships).where(eq(segmentMemberships.segmentId, segmentId));
  return n;
}
