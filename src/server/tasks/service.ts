import "server-only";
import { and, asc, count, desc, eq, inArray, isNotNull, lt, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db/client";
import { customerEvents, customers, followUpTasks, taskComments, user } from "@/db/schema";
import { UserError } from "@/server/actions";
import { isActiveMember } from "@/server/team/query";

export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const TASK_STATUSES = ["open", "in_progress", "completed", "cancelled"] as const;

export const taskInputSchema = z.object({
  title: z.string().trim().min(2, "Give the task a title").max(200),
  description: z.string().trim().max(4000).optional().nullable(),
  customerId: z.string().uuid().optional().nullable(),
  priority: z.enum(TASK_PRIORITIES).default("medium"),
  dueAt: z.coerce.date().optional().nullable(),
  assignedToUserId: z.string().max(64).optional().nullable(),
  recurrence: z
    .object({ every: z.coerce.number().int().min(1).max(365), unit: z.enum(["day", "week", "month"]) })
    .optional()
    .nullable(),
});
export type TaskInput = z.input<typeof taskInputSchema>;

type Actor = { tenantId: string; userId: string };

export async function createTask(
  tx: Tx,
  actor: Actor,
  input: TaskInput,
  opts: { source?: string; sourceRef?: string; parentTaskId?: string } = {},
): Promise<{ id: string }> {
  const data = taskInputSchema.parse(input);
  if (data.assignedToUserId && !(await isActiveMember(tx, actor.tenantId, data.assignedToUserId))) {
    throw new UserError("The selected team member is not part of this workspace.");
  }
  if (data.customerId) {
    const [c] = await tx.select({ id: customers.id }).from(customers).where(eq(customers.id, data.customerId)).limit(1);
    if (!c) throw new UserError("Customer not found.");
  }
  const [row] = await tx
    .insert(followUpTasks)
    .values({
      tenantId: actor.tenantId,
      title: data.title,
      description: data.description ?? null,
      customerId: data.customerId ?? null,
      priority: data.priority,
      dueAt: data.dueAt ?? null,
      assignedToUserId: data.assignedToUserId || null,
      recurrence: data.recurrence ?? null,
      parentTaskId: opts.parentTaskId ?? null,
      source: opts.source ?? "manual",
      sourceRef: opts.sourceRef ?? null,
      createdByUserId: actor.userId,
    })
    .returning({ id: followUpTasks.id });
  if (data.customerId) {
    await tx.insert(customerEvents).values({
      tenantId: actor.tenantId,
      customerId: data.customerId,
      kind: "task",
      summary: `Follow-up task created: ${data.title}`,
      data: { taskId: row.id },
      actorUserId: opts.source === "automation" ? null : actor.userId,
    });
  }
  return row;
}

function nextDue(from: Date, rec: { every: number; unit: "day" | "week" | "month" }): Date {
  const d = new Date(from);
  if (rec.unit === "day") d.setUTCDate(d.getUTCDate() + rec.every);
  if (rec.unit === "week") d.setUTCDate(d.getUTCDate() + rec.every * 7);
  if (rec.unit === "month") d.setUTCMonth(d.getUTCMonth() + rec.every);
  return d;
}

export async function updateTaskStatus(
  tx: Tx,
  actor: Actor,
  taskId: string,
  status: (typeof TASK_STATUSES)[number],
  outcome?: string | null,
): Promise<{ nextTaskId: string | null }> {
  const [task] = await tx.select().from(followUpTasks).where(eq(followUpTasks.id, taskId)).limit(1);
  if (!task) throw new UserError("Task not found.");
  const done = status === "completed";
  await tx
    .update(followUpTasks)
    .set({ status, outcome: outcome ?? task.outcome, completedAt: done ? new Date() : null })
    .where(eq(followUpTasks.id, taskId));

  if (task.customerId && (done || status === "cancelled")) {
    await tx.insert(customerEvents).values({
      tenantId: actor.tenantId,
      customerId: task.customerId,
      kind: "task",
      summary: `Follow-up ${done ? "completed" : "cancelled"}: ${task.title}${outcome ? ` — ${outcome}` : ""}`,
      data: { taskId },
      countsAsInteraction: done,
      actorUserId: actor.userId,
    });
    if (done) {
      await tx
        .update(customers)
        .set({ lastInteractionAt: sql`greatest(coalesce(${customers.lastInteractionAt}, now()), now())` })
        .where(eq(customers.id, task.customerId));
    }
  }

  // Recurring tasks spawn the next occurrence exactly once.
  if (done && task.recurrence && task.status !== "completed") {
    const base = task.dueAt ?? new Date();
    const next = await createTask(
      tx,
      actor,
      {
        title: task.title,
        description: task.description,
        customerId: task.customerId,
        priority: task.priority,
        dueAt: nextDue(base, task.recurrence),
        assignedToUserId: task.assignedToUserId,
        recurrence: task.recurrence,
      },
      { source: task.source, sourceRef: task.sourceRef ?? undefined, parentTaskId: task.id },
    );
    return { nextTaskId: next.id };
  }
  return { nextTaskId: null };
}

export async function addTaskComment(tx: Tx, actor: Actor, taskId: string, body: string): Promise<void> {
  const [task] = await tx.select({ id: followUpTasks.id }).from(followUpTasks).where(eq(followUpTasks.id, taskId)).limit(1);
  if (!task) throw new UserError("Task not found.");
  await tx.insert(taskComments).values({ tenantId: actor.tenantId, taskId, authorUserId: actor.userId, body });
}

export type TaskFilters = {
  view?: "mine" | "all" | "overdue" | "completed";
  assigneeId?: string;
  customerId?: string;
  userId: string;
  restrictToUserId?: string;
  page?: number;
};

export async function listTasks(tx: Tx, f: TaskFilters) {
  const conds: SQL[] = [];
  const now = new Date();
  const open = inArray(followUpTasks.status, ["open", "in_progress"]);
  if (f.view === "completed") conds.push(inArray(followUpTasks.status, ["completed", "cancelled"]));
  else conds.push(open);
  if (f.view === "mine") conds.push(eq(followUpTasks.assignedToUserId, f.userId));
  if (f.view === "overdue") conds.push(and(isNotNull(followUpTasks.dueAt), lt(followUpTasks.dueAt, now))!);
  if (f.assigneeId) conds.push(eq(followUpTasks.assignedToUserId, f.assigneeId));
  if (f.customerId) conds.push(eq(followUpTasks.customerId, f.customerId));
  if (f.restrictToUserId) conds.push(eq(followUpTasks.assignedToUserId, f.restrictToUserId));
  const where = and(...conds);
  const pageSize = 50;
  const page = Math.max(1, f.page ?? 1);
  const [{ total }] = await tx.select({ total: count() }).from(followUpTasks).where(where);
  const rows = await tx
    .select({
      task: followUpTasks,
      customerName: customers.fullName,
      assigneeName: user.name,
    })
    .from(followUpTasks)
    .leftJoin(customers, eq(customers.id, followUpTasks.customerId))
    .leftJoin(user, eq(user.id, followUpTasks.assignedToUserId))
    .where(where)
    .orderBy(
      f.view === "completed" ? desc(followUpTasks.completedAt) : sql`${followUpTasks.dueAt} asc nulls last`,
      asc(followUpTasks.createdAt),
    )
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return { rows, total, page, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getTask(tx: Tx, id: string) {
  const [row] = await tx
    .select({ task: followUpTasks, customerName: customers.fullName, assigneeName: user.name })
    .from(followUpTasks)
    .leftJoin(customers, eq(customers.id, followUpTasks.customerId))
    .leftJoin(user, eq(user.id, followUpTasks.assignedToUserId))
    .where(eq(followUpTasks.id, id))
    .limit(1);
  if (!row) return null;
  const comments = await tx
    .select({ c: taskComments, author: user.name })
    .from(taskComments)
    .leftJoin(user, eq(user.id, taskComments.authorUserId))
    .where(eq(taskComments.taskId, id))
    .orderBy(asc(taskComments.createdAt));
  return { ...row, comments };
}
