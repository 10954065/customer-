import "server-only";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db/client";
import { customerImports, customers } from "@/db/schema";
import { mapRow, type ImportTarget } from "@/lib/import/mapping";
import { UserError } from "@/server/actions";
import { recordAudit } from "@/server/audit";
import { assertWithinLimit } from "@/server/billing/limits";
import { createCustomer, DuplicateCustomerError, findDuplicate, setCustomerTags, type Actor } from "./service";
import { normalizePhone } from "@/lib/phone";
import { getTenantConfig } from "@/server/settings/tenant-settings";

export const MAX_IMPORT_ROWS = 20_000;
export const IMPORT_CHUNK_SIZE = 250;
const MAX_STORED_ERRORS = 500;

export const startImportSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  totalRows: z.number().int().min(1).max(MAX_IMPORT_ROWS),
  mapping: z.record(z.string().max(200), z.string().max(80)),
  duplicateStrategy: z.enum(["skip", "update"]),
});

export const chunkSchema = z.object({
  importId: z.string().uuid(),
  rows: z
    .array(z.object({ rowNumber: z.number().int().min(1), values: z.record(z.string().max(200), z.unknown()) }))
    .max(IMPORT_CHUNK_SIZE),
  final: z.boolean(),
});

export async function startImport(tx: Tx, actor: Actor, input: z.infer<typeof startImportSchema>): Promise<{ id: string }> {
  const [row] = await tx
    .insert(customerImports)
    .values({
      tenantId: actor.tenantId,
      fileName: input.fileName,
      status: "importing",
      totalRows: input.totalRows,
      mapping: input.mapping,
      duplicateStrategy: input.duplicateStrategy,
      createdByUserId: actor.userId,
      errors: [],
    })
    .returning({ id: customerImports.id });
  return row;
}

export type ChunkResult = { imported: number; updated: number; skipped: number; errors: { row: number; field: string; message: string }[] };

/**
 * Import one chunk. Every row is re-validated on the server; invalid rows are
 * reported and never imported. Each row runs in its own savepoint so one bad
 * row cannot corrupt the rest of the chunk.
 */
export async function importChunk(tx: Tx, actor: Actor, input: z.infer<typeof chunkSchema>): Promise<ChunkResult> {
  const [imp] = await tx.select().from(customerImports).where(eq(customerImports.id, input.importId)).limit(1);
  if (!imp || imp.status !== "importing") throw new UserError("This import is not in progress.");
  const mapping = (imp.mapping ?? {}) as Record<string, ImportTarget>;
  const config = await getTenantConfig(tx);
  const result: ChunkResult = { imported: 0, updated: 0, skipped: 0, errors: [] };

  const mapped = input.rows.map((r) => ({ rowNumber: r.rowNumber, res: mapRow(r.values, mapping) }));
  const valid = mapped.filter((m) => m.res.ok).length;
  if (valid > 0) await assertWithinLimit(tx, actor.tenantId, "customers", valid);

  for (const { rowNumber, res } of mapped) {
    if (!res.ok) {
      for (const e of res.errors) result.errors.push({ row: rowNumber, ...e });
      continue;
    }
    try {
      await tx.transaction(async (sp) => {
        try {
          await createCustomer(sp, actor, res.data, { source: "import", skipLimitCheck: true });
          result.imported++;
        } catch (error) {
          if (!(error instanceof DuplicateCustomerError)) throw error;
          if (imp.duplicateStrategy !== "update") {
            result.skipped++;
            return;
          }
          // Update only fields present in the file; never blank out existing data.
          const phone = res.data.phone ? normalizePhone(res.data.phone, res.data.country ?? config.country) : null;
          const dup = await findDuplicate(sp, phone && phone.ok ? phone.e164 : null, res.data.email);
          if (!dup) {
            result.skipped++;
            return;
          }
          const [current] = await sp.select({ customFields: customers.customFields }).from(customers).where(eq(customers.id, dup.id));
          const patch: Partial<typeof customers.$inferInsert> = {};
          if (res.data.firstName) patch.firstName = res.data.firstName;
          if (res.data.lastName) patch.lastName = res.data.lastName;
          if (res.data.email) patch.email = res.data.email;
          if (res.data.birthMonth && res.data.birthDay) {
            patch.birthMonth = res.data.birthMonth;
            patch.birthDay = res.data.birthDay;
            patch.birthYear = res.data.birthYear ?? null;
          }
          if (res.data.category) patch.category = res.data.category;
          if (res.data.source) patch.source = res.data.source;
          if (Object.keys(res.data.customFields).length) {
            patch.customFields = { ...(current?.customFields ?? {}), ...res.data.customFields };
          }
          if (Object.keys(patch).length) await sp.update(customers).set(patch).where(eq(customers.id, dup.id));
          if (res.data.tags.length) await setCustomerTags(sp, actor.tenantId, dup.id, res.data.tags);
          result.updated++;
        }
      });
    } catch (error) {
      const message = error instanceof UserError ? error.message : "Could not import this row.";
      result.errors.push({ row: rowNumber, field: "row", message });
    }
  }

  const storedErrors = [...(imp.errors ?? []), ...result.errors].slice(0, MAX_STORED_ERRORS);
  await tx
    .update(customerImports)
    .set({
      importedRows: imp.importedRows + result.imported + result.updated,
      skippedRows: imp.skippedRows + result.skipped,
      errorRows: imp.errorRows + new Set(result.errors.map((e) => e.row)).size,
      errors: storedErrors,
      ...(input.final ? { status: "completed" as const, completedAt: new Date() } : {}),
    })
    .where(eq(customerImports.id, imp.id));

  if (input.final) {
    await recordAudit(tx, {
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      action: "customers.imported",
      entityType: "customer_import",
      entityId: imp.id,
      metadata: { fileName: imp.fileName },
    });
  }
  return result;
}

export async function listImports(tx: Tx, limit = 20) {
  return tx.select().from(customerImports).orderBy(desc(customerImports.createdAt)).limit(limit);
}
