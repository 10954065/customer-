import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { customers } from "@/db/schema";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { listActiveMembers } from "@/server/team/query";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";
import { AppointmentForm } from "./appointment-form";

export const metadata: Metadata = { title: "Book appointment" };

export default async function NewAppointmentPage({ searchParams }: PageProps<"/appointments/new">) {
  const ctx = await requireTenantPage("appointments.write");
  const sp = await searchParams;
  const customerId = typeof sp.customerId === "string" && /^[0-9a-f-]{36}$/i.test(sp.customerId) ? sp.customerId : null;
  const { members, customer } = await tenantTx(ctx, async (tx) => ({
    members: await listActiveMembers(tx, ctx.tenantId),
    customer: customerId ? ((await tx.select({ id: customers.id, fullName: customers.fullName }).from(customers).where(eq(customers.id, customerId)).limit(1))[0] ?? null) : null,
  }));
  return (
    <PageBody className="max-w-2xl">
      <PageHeader title="Book appointment" description={`Times are in ${ctx.profile!.timezone.replaceAll("_", " ")}.`} />
      <AppointmentForm members={members.map((m) => ({ userId: m.userId, name: m.name }))} defaultCustomer={customer} />
    </PageBody>
  );
}
