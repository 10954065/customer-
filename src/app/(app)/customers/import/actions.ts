"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { runAction, type ActionResult } from "@/server/actions";
import { chunkSchema, importChunk, startImport, startImportSchema, type ChunkResult } from "@/server/customers/import";
import { authorize, tenantTx } from "@/server/tenancy/context";

export async function startImportAction(input: z.input<typeof startImportSchema>): Promise<ActionResult<{ id: string }>> {
  return runAction("import.start", async () => {
    const ctx = await authorize("customers.import");
    const data = startImportSchema.parse(input);
    return tenantTx(ctx, (tx) => startImport(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, data));
  });
}

export async function importChunkAction(input: z.input<typeof chunkSchema>): Promise<ActionResult<ChunkResult>> {
  return runAction("import.chunk", async () => {
    const ctx = await authorize("customers.import");
    const data = chunkSchema.parse(input);
    const res = await tenantTx(ctx, (tx) => importChunk(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, data));
    if (data.final) revalidatePath("/customers");
    return res;
  });
}
