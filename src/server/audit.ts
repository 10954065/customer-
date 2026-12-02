import "server-only";
import type { DbOrTx } from "@/db/client";
import { auditLogs } from "@/db/schema";

export type AuditEntry = {
  tenantId: string | null;
  actorUserId: string | null;
  actorType?: "user" | "system" | "platform_admin" | "ai";
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
};

/**
 * Append an audit record. Must be called inside the same transaction as the
 * change it describes. Never put secrets in metadata.
 */
export async function recordAudit(db: DbOrTx, entry: AuditEntry): Promise<void> {
  await db.insert(auditLogs).values({
    tenantId: entry.tenantId,
    actorUserId: entry.actorUserId,
    actorType: entry.actorType ?? "user",
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    metadata: entry.metadata,
    ipAddress: entry.ipAddress ?? null,
  });
}
