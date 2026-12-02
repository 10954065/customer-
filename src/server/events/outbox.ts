import "server-only";
import type { DbOrTx } from "@/db/client";
import { domainEvents } from "@/db/schema";

export const DOMAIN_EVENT_TYPES = [
  "customer.created",
  "customer.updated",
  "customer.status_changed",
  "purchase.recorded",
  "appointment.created",
  "appointment.missed",
  "appointment.completed",
  "feedback.received",
  "complaint.submitted",
  "complaint.resolved",
  "segment.entered",
] as const;

export type DomainEventType = (typeof DOMAIN_EVENT_TYPES)[number];

/**
 * Append a domain event to the outbox. MUST be called with the same
 * transaction as the change it describes so events are never lost or
 * emitted for rolled-back changes.
 */
export async function emitEvent(
  db: DbOrTx,
  event: { tenantId: string; type: DomainEventType; customerId?: string | null; payload?: Record<string, unknown> },
): Promise<void> {
  await db.insert(domainEvents).values({
    tenantId: event.tenantId,
    type: event.type,
    customerId: event.customerId ?? null,
    payload: event.payload ?? {},
  });
}
