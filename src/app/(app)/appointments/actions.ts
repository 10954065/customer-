"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, type ActionResult } from "@/server/actions";
import {
  APPOINTMENT_STATUSES,
  createAppointment,
  rescheduleAppointment,
  setAppointmentStatus,
  type AppointmentInput,
} from "@/server/appointments/service";
import { assertCustomerVisible } from "@/server/customers/access";
import { authorize, tenantTx } from "@/server/tenancy/context";

export async function createAppointmentAction(input: AppointmentInput): Promise<ActionResult<{ id: string }>> {
  return runAction("appointments.create", async () => {
    const ctx = await authorize("appointments.write");
    const res = await tenantTx(ctx, async (tx) => {
      await assertCustomerVisible(tx, ctx, z.string().uuid().parse(input.customerId));
      return createAppointment(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, input);
    });
    revalidatePath("/appointments");
    return res;
  }, "Appointment booked.");
}

export async function setAppointmentStatusAction(id: string, status: string): Promise<ActionResult> {
  return runAction("appointments.status", async () => {
    const ctx = await authorize("appointments.write");
    await tenantTx(ctx, (tx) =>
      setAppointmentStatus(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, z.string().uuid().parse(id), z.enum(APPOINTMENT_STATUSES).parse(status)),
    );
    revalidatePath("/appointments");
    return undefined;
  }, "Appointment updated.");
}

export async function rescheduleAppointmentAction(id: string, startsAt: string): Promise<ActionResult<{ id: string }>> {
  return runAction("appointments.reschedule", async () => {
    const ctx = await authorize("appointments.write");
    const date = z.coerce.date().parse(startsAt);
    const res = await tenantTx(ctx, (tx) => rescheduleAppointment(tx, { tenantId: ctx.tenantId, userId: ctx.user.id }, z.string().uuid().parse(id), date));
    revalidatePath("/appointments");
    return res;
  }, "Appointment rescheduled.");
}
