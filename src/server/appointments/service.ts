import "server-only";
import { and, asc, desc, eq, gte, lt, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db/client";
import { appointments, customerEvents, customers, user } from "@/db/schema";
import { UserError } from "@/server/actions";
import { emitEvent } from "@/server/events/outbox";
import { isActiveMember } from "@/server/team/query";

export const APPOINTMENT_STATUSES = ["scheduled", "confirmed", "completed", "cancelled", "missed", "rescheduled"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const appointmentInputSchema = z
  .object({
    customerId: z.string().uuid("Choose a customer"),
    title: z.string().trim().min(2, "Describe the appointment").max(200),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date().optional().nullable(),
    staffUserId: z.string().max(64).optional().nullable(),
    notes: z.string().trim().max(2000).optional().nullable(),
  })
  .refine((v) => !v.endsAt || v.endsAt > v.startsAt, { message: "End time must be after the start", path: ["endsAt"] });
export type AppointmentInput = z.input<typeof appointmentInputSchema>;

type Actor = { tenantId: string; userId: string };

/** Allowed status transitions — keeps history consistent. */
const TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  scheduled: ["confirmed", "completed", "cancelled", "missed", "rescheduled"],
  confirmed: ["completed", "cancelled", "missed", "rescheduled"],
  completed: [],
  cancelled: [],
  missed: ["rescheduled"],
  rescheduled: [],
};

export function canTransition(from: AppointmentStatus, to: AppointmentStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export async function createAppointment(tx: Tx, actor: Actor, input: AppointmentInput): Promise<{ id: string }> {
  const data = appointmentInputSchema.parse(input);
  const [cust] = await tx.select({ id: customers.id, lifecycle: customers.lifecycle }).from(customers).where(eq(customers.id, data.customerId)).limit(1);
  if (!cust || cust.lifecycle !== "active") throw new UserError("Customer not found.");
  if (data.staffUserId && !(await isActiveMember(tx, actor.tenantId, data.staffUserId))) {
    throw new UserError("The selected staff member is not part of this workspace.");
  }
  const [row] = await tx
    .insert(appointments)
    .values({
      tenantId: actor.tenantId,
      customerId: data.customerId,
      title: data.title,
      startsAt: data.startsAt,
      endsAt: data.endsAt ?? null,
      staffUserId: data.staffUserId || null,
      notes: data.notes ?? null,
      createdByUserId: actor.userId,
    })
    .returning({ id: appointments.id });
  await tx.insert(customerEvents).values({
    tenantId: actor.tenantId,
    customerId: data.customerId,
    kind: "appointment",
    summary: `Appointment booked: ${data.title}`,
    data: { appointmentId: row.id, startsAt: data.startsAt.toISOString() },
    actorUserId: actor.userId,
  });
  await emitEvent(tx, {
    tenantId: actor.tenantId,
    type: "appointment.created",
    customerId: data.customerId,
    payload: { appointmentId: row.id, startsAt: data.startsAt.toISOString(), title: data.title },
  });
  return row;
}

export async function setAppointmentStatus(tx: Tx, actor: Actor, id: string, status: AppointmentStatus): Promise<void> {
  const [appt] = await tx.select().from(appointments).where(eq(appointments.id, id)).limit(1);
  if (!appt) throw new UserError("Appointment not found.");
  if (!canTransition(appt.status, status)) {
    throw new UserError(`An appointment that is ${appt.status} can't be marked ${status}.`);
  }
  await tx.update(appointments).set({ status }).where(eq(appointments.id, id));
  await tx.insert(customerEvents).values({
    tenantId: actor.tenantId,
    customerId: appt.customerId,
    kind: "appointment",
    summary: `Appointment ${status}: ${appt.title}`,
    data: { appointmentId: id },
    countsAsInteraction: status === "completed",
    actorUserId: actor.userId,
  });
  if (status === "missed" || status === "completed") {
    await emitEvent(tx, {
      tenantId: actor.tenantId,
      type: status === "missed" ? "appointment.missed" : "appointment.completed",
      customerId: appt.customerId,
      payload: { appointmentId: id, title: appt.title },
    });
  }
}

export async function rescheduleAppointment(tx: Tx, actor: Actor, id: string, startsAt: Date, endsAt?: Date | null): Promise<{ id: string }> {
  const [appt] = await tx.select().from(appointments).where(eq(appointments.id, id)).limit(1);
  if (!appt) throw new UserError("Appointment not found.");
  if (!canTransition(appt.status, "rescheduled")) throw new UserError("This appointment can no longer be rescheduled.");
  const next = await createAppointment(tx, actor, {
    customerId: appt.customerId,
    title: appt.title,
    startsAt,
    endsAt: endsAt ?? null,
    staffUserId: appt.staffUserId,
    notes: appt.notes,
  });
  await tx.update(appointments).set({ status: "rescheduled", rescheduledToId: next.id }).where(eq(appointments.id, id));
  return next;
}

export async function listAppointments(tx: Tx, f: { from: Date; to: Date; staffUserId?: string; customerId?: string; past?: boolean }) {
  const conds: SQL[] = [gte(appointments.startsAt, f.from), lt(appointments.startsAt, f.to)];
  if (f.staffUserId) conds.push(eq(appointments.staffUserId, f.staffUserId));
  if (f.customerId) conds.push(eq(appointments.customerId, f.customerId));
  return tx
    .select({ appt: appointments, customerName: customers.fullName, staffName: user.name })
    .from(appointments)
    .innerJoin(customers, eq(customers.id, appointments.customerId))
    .leftJoin(user, eq(user.id, appointments.staffUserId))
    .where(and(...conds))
    .orderBy(f.past ? desc(appointments.startsAt) : asc(appointments.startsAt))
    .limit(300);
}
