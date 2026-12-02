/**
 * Transactional outbox. Domain events are written in the SAME transaction as
 * the change that caused them; the worker dispatches them to segment
 * refreshes and automation triggers. This guarantees no trigger is lost if
 * the process crashes after commit. Tenant-owned (RLS).
 */
import { index, integer, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { tenants } from "./tenancy";
import { createdAt, id, tsz } from "./_shared";

export const domainEvents = pgTable(
  "domain_events",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    /** e.g. customer.created, purchase.recorded, appointment.created, feedback.received */
    type: text("type").notNull(),
    customerId: uuid("customer_id"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    processedAt: tsz("processed_at"),
    createdAt: createdAt(),
  },
  (t) => [index("domain_events_pending_idx").on(t.processedAt, t.createdAt)],
);
