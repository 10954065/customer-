"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, type ActionResult } from "@/server/actions";
import { recordAudit } from "@/server/audit";
import { authorize, tenantTx } from "@/server/tenancy/context";
import { createSegment, deleteSegment, getSegment, previewSegment, refreshSegment, updateSegment } from "@/server/segments/service";

const segmentSchema = z.object({
  name: z.string().trim().min(2, "Name the segment").max(80),
  description: z.string().trim().max(300).optional().nullable(),
  rules: z.unknown(),
});

export async function previewSegmentAction(rules: unknown): Promise<ActionResult<{ count: number; sample: { id: string; fullName: string }[] }>> {
  return runAction("segments.preview", async () => {
    const ctx = await authorize("segments.read");
    const res = await tenantTx(ctx, (tx) => previewSegment(tx, rules, ctx.profile!.timezone));
    return { count: res.count, sample: res.sample.map((s) => ({ id: s.id, fullName: s.fullName })) };
  });
}

export async function saveSegmentAction(id: string | null, input: z.input<typeof segmentSchema>): Promise<ActionResult<{ id: string }>> {
  return runAction("segments.save", async () => {
    const ctx = await authorize("segments.write");
    const data = segmentSchema.parse(input);
    const tz = ctx.profile!.timezone;
    const result = await tenantTx(ctx, async (tx) => {
      if (id) {
        const segId = z.string().uuid().parse(id);
        await updateSegment(tx, ctx.tenantId, segId, data, tz);
        return { id: segId };
      }
      const created = await createSegment(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, data, tz);
      await recordAudit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.user.id, action: "segment.created", entityType: "segment", entityId: created.id });
      return created;
    });
    revalidatePath("/segments");
    return result;
  }, "Segment saved.");
}

export async function refreshSegmentAction(id: string): Promise<ActionResult<{ members: number }>> {
  return runAction("segments.refresh", async () => {
    const ctx = await authorize("segments.read");
    const segId = z.string().uuid().parse(id);
    const r = await tenantTx(ctx, (tx) => refreshSegment(tx, ctx.tenantId, segId, ctx.profile!.timezone));
    revalidatePath("/segments");
    return { members: r.members };
  }, "Segment refreshed.");
}

export async function deleteSegmentAction(id: string): Promise<ActionResult> {
  return runAction("segments.delete", async () => {
    const ctx = await authorize("segments.write");
    const segId = z.string().uuid().parse(id);
    await tenantTx(ctx, async (tx) => {
      const seg = await getSegment(tx, segId);
      if (!seg) return;
      await deleteSegment(tx, segId);
      await recordAudit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.user.id, action: "segment.deleted", entityType: "segment", entityId: segId, metadata: { name: seg.name } });
    });
    revalidatePath("/segments");
    return undefined;
  }, "Segment deleted.");
}
