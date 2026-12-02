import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageBody, PageHeader } from "@/components/app/page-header";
import { can } from "@/lib/permissions";
import { listAppointments } from "@/server/appointments/service";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";
import { AppointmentActions } from "./appointment-actions";

export const metadata: Metadata = { title: "Appointments" };

const STATUS_STYLE: Record<string, string> = {
  scheduled: "bg-secondary text-secondary-foreground",
  confirmed: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  completed: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground line-through",
  missed: "bg-destructive/15 text-destructive",
  rescheduled: "bg-muted text-muted-foreground",
};

export default async function AppointmentsPage({ searchParams }: PageProps<"/appointments">) {
  const ctx = await requireTenantPage("appointments.read");
  const sp = await searchParams;
  const past = sp.view === "past";
  const profile = ctx.profile!;
  const now = new Date();
  const range = past
    ? { from: new Date(now.getTime() - 90 * 86_400_000), to: now, past: true }
    : { from: new Date(now.getTime() - 12 * 3_600_000), to: new Date(now.getTime() + 60 * 86_400_000) };
  const rows = await tenantTx(ctx, (tx) => listAppointments(tx, range));
  const dayFmt = new Intl.DateTimeFormat(profile.locale, { weekday: "long", day: "numeric", month: "long", timeZone: profile.timezone });
  const timeFmt = new Intl.DateTimeFormat(profile.locale, { timeStyle: "short", timeZone: profile.timezone });
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const key = dayFmt.format(r.appt.startsAt);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const canWrite = can(ctx.permissions, "appointments.write");

  return (
    <PageBody className="max-w-4xl">
      <PageHeader
        title="Appointments & reminders"
        description="Bookings linked to customers. Automations can send confirmations, reminders and missed-appointment follow-ups."
        actions={
          canWrite && (
            <Button asChild size="sm">
              <Link href="/appointments/new">
                <Plus /> Book appointment
              </Link>
            </Button>
          )
        }
      />
      <nav className="flex gap-1 rounded-lg border bg-card p-1 text-sm" aria-label="Appointment views">
        <Link href="/appointments" className={`rounded-md px-3 py-1.5 ${!past ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>
          Upcoming
        </Link>
        <Link href="/appointments?view=past" className={`rounded-md px-3 py-1.5 ${past ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>
          Past 90 days
        </Link>
      </nav>
      {rows.length === 0 ? (
        <EmptyState icon={CalendarClock} title={past ? "No past appointments" : "No upcoming appointments"} description="Book appointments for customers to track visits and send reminders." />
      ) : (
        [...groups.entries()].map(([day, items]) => (
          <section key={day} className="space-y-2">
            <h2 className="text-sm font-semibold text-muted-foreground">{day}</h2>
            <ul className="divide-y rounded-xl border bg-card">
              {items.map(({ appt, customerName, staffName }) => (
                <li key={appt.id} className="flex items-center gap-4 p-4">
                  <span className="w-16 shrink-0 text-sm font-semibold tabular-nums">{timeFmt.format(appt.startsAt)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{appt.title}</p>
                    <p className="text-sm text-muted-foreground">
                      <Link href={`/customers/${appt.customerId}`} className="hover:underline">
                        {customerName}
                      </Link>
                      {staffName ? ` · with ${staffName}` : ""}
                    </p>
                  </div>
                  <Badge className={`capitalize ${STATUS_STYLE[appt.status]}`} variant="secondary">
                    {appt.status}
                  </Badge>
                  {canWrite && <AppointmentActions id={appt.id} status={appt.status} />}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </PageBody>
  );
}
