/** Automation engine tables. All tenant-owned (RLS). Job queue storage lives in the pg-boss schema. */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { customers } from "./customers";
import { tenants } from "./tenancy";
import { createdAt, id, tsz, updatedAt } from "./_shared";

export const workflowStatus = pgEnum("workflow_status", ["draft", "active", "paused", "archived"]);

export const workflows = pgTable(
  "workflows",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    status: workflowStatus("status").notNull().default("draft"),
    /** Trigger type (denormalised from the active version for fast event routing). */
    triggerType: text("trigger_type").notNull(),
    activeVersionId: uuid("active_version_id"),
    /** True when any action in the active version sends a customer-facing message. */
    sendsMessages: boolean("sends_messages").notNull().default(false),
    /** Explicit human approval is required before message-sending workflows go live. */
    approvedByUserId: text("approved_by_user_id"),
    approvedAt: tsz("approved_at"),
    templateKey: text("template_key"),
    /** Max times one customer can enter this workflow (null = unlimited). */
    maxRunsPerCustomer: integer("max_runs_per_customer"),
    createdByUserId: text("created_by_user_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("workflow_tenant_trigger_idx").on(t.tenantId, t.status, t.triggerType)],
);

/** Immutable snapshots of a workflow definition. Executions pin the version they started on. */
export const workflowVersions = pgTable(
  "workflow_versions",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    workflowId: uuid("workflow_id")
      .notNull()
      .references(() => workflows.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    /** WorkflowDefinition (see src/lib/automation/types.ts): trigger + ordered nodes. */
    definition: jsonb("definition").notNull(),
    createdByUserId: text("created_by_user_id"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("workflow_version_uq").on(t.workflowId, t.version)],
);

export const executionStatus = pgEnum("execution_status", [
  "pending",
  "running",
  "waiting",
  "completed",
  "failed",
  "cancelled",
  "skipped",
]);

export const workflowExecutions = pgTable(
  "workflow_executions",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    workflowId: uuid("workflow_id")
      .notNull()
      .references(() => workflows.id, { onDelete: "cascade" }),
    versionId: uuid("version_id")
      .notNull()
      .references(() => workflowVersions.id),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "cascade" }),
    /**
     * Idempotency key: one execution per (workflow, trigger event).
     * e.g. "birthday:<customerId>:2026" or "event:<eventId>".
     */
    dedupeKey: text("dedupe_key").notNull(),
    status: executionStatus("status").notNull().default("pending"),
    /** Index of the next node to run. */
    currentStep: integer("current_step").notNull().default(0),
    triggerPayload: jsonb("trigger_payload").$type<Record<string, unknown>>(),
    isTest: boolean("is_test").notNull().default(false),
    error: text("error"),
    resumeAt: tsz("resume_at"),
    startedAt: tsz("started_at"),
    finishedAt: tsz("finished_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("execution_dedupe_uq").on(t.workflowId, t.dedupeKey),
    index("execution_tenant_status_idx").on(t.tenantId, t.status, t.createdAt),
    index("execution_workflow_idx").on(t.tenantId, t.workflowId, t.createdAt),
  ],
);

export const workflowExecutionSteps = pgTable(
  "workflow_execution_steps",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    executionId: uuid("execution_id")
      .notNull()
      .references(() => workflowExecutions.id, { onDelete: "cascade" }),
    stepIndex: integer("step_index").notNull(),
    nodeType: text("node_type").notNull(),
    status: executionStatus("status").notNull(),
    attempt: integer("attempt").notNull().default(1),
    output: jsonb("output").$type<Record<string, unknown>>(),
    error: text("error"),
    startedAt: tsz("started_at").notNull().defaultNow(),
    finishedAt: tsz("finished_at"),
  },
  (t) => [
    /** A step only succeeds once per execution: protects against duplicate actions on retry. */
    uniqueIndex("execution_step_uq").on(t.executionId, t.stepIndex, t.attempt),
    index("execution_step_exec_idx").on(t.tenantId, t.executionId),
  ],
);
