"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can } from "@/lib/permissions";
import { runAction, type ActionResult } from "@/server/actions";
import { assertCustomerVisible } from "@/server/customers/access";
import { authorize, ForbiddenError, tenantTx } from "@/server/tenancy/context";
import { addTaskComment, createTask, getTask, TASK_STATUSES, updateTaskStatus, type TaskInput } from "@/server/tasks/service";

export async function createTaskAction(input: TaskInput): Promise<ActionResult<{ id: string }>> {
  return runAction("tasks.create", async () => {
    const ctx = await authorize("tasks.write");
    // Assigning work to someone else requires tasks.assign.
    if (input.assignedToUserId && input.assignedToUserId !== ctx.user.id && !can(ctx.permissions, "tasks.assign")) {
      throw new ForbiddenError("You can only assign tasks to yourself.");
    }
    const res = await tenantTx(ctx, async (tx) => {
      if (input.customerId) await assertCustomerVisible(tx, ctx, input.customerId);
      return createTask(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, input);
    });
    revalidatePath("/tasks");
    return res;
  }, "Task created.");
}

export async function setTaskStatusAction(taskId: string, status: string, outcome?: string): Promise<ActionResult> {
  return runAction("tasks.status", async () => {
    const ctx = await authorize("tasks.write");
    const id = z.string().uuid().parse(taskId);
    const st = z.enum(TASK_STATUSES).parse(status);
    await tenantTx(ctx, async (tx) => {
      const t = await getTask(tx, id);
      if (!t) throw new ForbiddenError("Task not found.");
      if (!can(ctx.permissions, "tasks.assign") && t.task.assignedToUserId && t.task.assignedToUserId !== ctx.user.id) {
        throw new ForbiddenError("This task is assigned to someone else.");
      }
      return updateTaskStatus(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, id, st, outcome?.slice(0, 2000) ?? null);
    });
    revalidatePath("/tasks");
    return undefined;
  }, "Task updated.");
}

export async function addTaskCommentAction(taskId: string, body: string): Promise<ActionResult> {
  return runAction("tasks.comment", async () => {
    const ctx = await authorize("tasks.write");
    const id = z.string().uuid().parse(taskId);
    const text = z.string().trim().min(1).max(2000).parse(body);
    await tenantTx(ctx, (tx) => addTaskComment(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, id, text));
    revalidatePath("/tasks");
    return undefined;
  }, "Comment added.");
}
