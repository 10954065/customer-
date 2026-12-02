import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDbPools, withTenant } from "@/db/client";
import { appointments, domainEvents, followUpTasks } from "@/db/schema";
import { customerInputSchema } from "@/lib/validation/customer";
import { createCustomer } from "@/server/customers/service";
import { createTask, updateTaskStatus } from "@/server/tasks/service";
import { canTransition, createAppointment, rescheduleAppointment, setAppointmentStatus } from "@/server/appointments/service";
import { addImportantDate, listUpcomingOccasions } from "@/server/occasions/service";
import { createTestWorkspace, destroyTestWorkspace } from "../support/fixtures";

let ws: Awaited<ReturnType<typeof createTestWorkspace>>;
let customerId = "";

beforeAll(async () => {
  ws = await createTestWorkspace();
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Accra", month: "numeric", day: "numeric" }).formatToParts(now);
  const month = Number(parts.find((p) => p.type === "month")!.value);
  const day = Number(parts.find((p) => p.type === "day")!.value);
  const c = await withTenant(ws.tenantId, (tx) =>
    createCustomer(tx, ws.actor, customerInputSchema.parse({ firstName: "Abena", phone: "0244999888", birthMonth: month, birthDay: day, birthYear: 1990 })),
  );
  customerId = c.id;
});
afterAll(async () => {
  await destroyTestWorkspace(ws);
  await closeDbPools();
});

describe("follow-up tasks", () => {
  it("creates the next occurrence exactly once when a recurring task is completed", async () => {
    const due = new Date("2026-06-01T09:00:00Z");
    const t = await withTenant(ws.tenantId, (tx) =>
      createTask(tx, ws.actor, { title: "Weekly check-in", customerId, dueAt: due, recurrence: { every: 1, unit: "week" } }),
    );
    const first = await withTenant(ws.tenantId, (tx) => updateTaskStatus(tx, ws.actor, t.id, "completed", "Called"));
    expect(first.nextTaskId).not.toBeNull();
    const again = await withTenant(ws.tenantId, (tx) => updateTaskStatus(tx, ws.actor, t.id, "completed"));
    expect(again.nextTaskId).toBeNull();
    const [next] = await withTenant(ws.tenantId, (tx) => tx.select().from(followUpTasks).where(eq(followUpTasks.id, first.nextTaskId!)));
    expect(next.dueAt?.toISOString()).toBe("2026-06-08T09:00:00.000Z");
    expect(next.parentTaskId).toBe(t.id);
  });

  it("refuses to assign tasks to people outside the workspace", async () => {
    await expect(
      withTenant(ws.tenantId, (tx) => createTask(tx, ws.actor, { title: "Bad assign", assignedToUserId: "someone-else" })),
    ).rejects.toThrow(/not part of this workspace/);
  });
});

describe("appointments", () => {
  it("enforces valid status transitions", () => {
    expect(canTransition("scheduled", "missed")).toBe(true);
    expect(canTransition("completed", "missed")).toBe(false);
    expect(canTransition("cancelled", "confirmed")).toBe(false);
  });

  it("emits domain events for automations and links reschedules", async () => {
    const a = await withTenant(ws.tenantId, (tx) =>
      createAppointment(tx, ws.actor, { customerId, title: "Fitting", startsAt: new Date(Date.now() + 86_400_000) }),
    );
    await withTenant(ws.tenantId, (tx) => setAppointmentStatus(tx, ws.actor, a.id, "missed"));
    const b = await withTenant(ws.tenantId, (tx) => rescheduleAppointment(tx, ws.actor, a.id, new Date(Date.now() + 3 * 86_400_000)));
    const [old] = await withTenant(ws.tenantId, (tx) => tx.select().from(appointments).where(eq(appointments.id, a.id)));
    expect(old.status).toBe("rescheduled");
    expect(old.rescheduledToId).toBe(b.id);
    const events = await withTenant(ws.tenantId, (tx) => tx.select().from(domainEvents).where(eq(domainEvents.customerId, customerId)));
    const types = events.map((e) => e.type);
    expect(types).toContain("appointment.created");
    expect(types).toContain("appointment.missed");
    await expect(withTenant(ws.tenantId, (tx) => setAppointmentStatus(tx, ws.actor, a.id, "completed"))).rejects.toThrow();
  });
});

describe("occasions", () => {
  it("lists today's birthday with the age being celebrated and stored important dates", async () => {
    await withTenant(ws.tenantId, (tx) =>
      addImportantDate(tx, ws.tenantId, { customerId, kind: "wedding_anniversary", month: 12, day: 31, year: 2015 }),
    );
    const list = await withTenant(ws.tenantId, (tx) => listUpcomingOccasions(tx, "Africa/Accra", 7));
    const bday = list.find((o) => o.kind === "birthday" && o.customerId === customerId);
    expect(bday?.inDays).toBe(0);
    expect(bday?.years).toBe(new Date().getUTCFullYear() - 1990);
  });

  it("rejects impossible dates", async () => {
    await expect(
      withTenant(ws.tenantId, (tx) => addImportantDate(tx, ws.tenantId, { customerId, kind: "custom", month: 4, day: 31 })),
    ).rejects.toThrow(/doesn't exist/);
  });
});
