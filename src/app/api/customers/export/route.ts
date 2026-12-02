import { and, asc, eq, gt } from "drizzle-orm";
import { customers } from "@/db/schema";
import { recordAudit } from "@/server/audit";
import { assertFeature } from "@/server/billing/limits";
import { logger } from "@/server/logger";
import { AuthError, authorize, canSeeAllCustomers, ForbiddenError, tenantTx } from "@/server/tenancy/context";
import { UserError } from "@/server/actions";

const COLUMNS = [
  ["id", "ID"],
  ["fullName", "Full name"],
  ["firstName", "First name"],
  ["lastName", "Last name"],
  ["phone", "Phone"],
  ["email", "Email"],
  ["country", "Country"],
  ["birthMonth", "Birth month"],
  ["birthDay", "Birth day"],
  ["category", "Category"],
  ["source", "Source"],
  ["health", "Status"],
  ["totalPurchases", "Purchases"],
  ["totalValue", "Total value"],
  ["lastPurchaseAt", "Last purchase"],
  ["smsMarketingConsent", "SMS marketing consent"],
  ["createdAt", "Created"],
] as const;

/** Escape for CSV and neutralise spreadsheet formula injection (=, +, -, @). */
function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET() {
  try {
    const ctx = await authorize("customers.export");
    const restrict = canSeeAllCustomers(ctx) ? null : ctx.user.id;
    const lines: string[] = [COLUMNS.map(([, h]) => h).join(",")];
    let count = 0;
    await tenantTx(ctx, async (tx) => {
      await assertFeature(tx, "dataExport");
      let cursor = "00000000-0000-0000-0000-000000000000";
      for (;;) {
        const batch = await tx
          .select()
          .from(customers)
          .where(and(eq(customers.lifecycle, "active"), gt(customers.id, cursor), restrict ? eq(customers.assignedToUserId, restrict) : undefined))
          .orderBy(asc(customers.id))
          .limit(2000);
        if (batch.length === 0) break;
        for (const c of batch) {
          const row = { ...c, health: c.healthOverride ?? c.health } as Record<string, unknown>;
          lines.push(COLUMNS.map(([k]) => csvCell(row[k])).join(","));
        }
        count += batch.length;
        cursor = batch[batch.length - 1].id;
      }
      await recordAudit(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.user.id,
        action: "customers.exported",
        entityType: "customer",
        metadata: { rows: count },
      });
    });
    const date = new Date().toISOString().slice(0, 10);
    return new Response("﻿" + lines.join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="customers-${date}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof AuthError) return new Response("Unauthorized", { status: 401 });
    if (error instanceof ForbiddenError || error instanceof UserError) return new Response(error.message, { status: 403 });
    logger.error("customers.export.failed", { error });
    return new Response("Export failed", { status: 500 });
  }
}
