import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { customers } from "@/db/schema";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { can } from "@/lib/permissions";
import { listActiveMembers } from "@/server/team/query";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";
import { TaskForm } from "./task-form";

export const metadata: Metadata = { title: "New task" };

export default async function NewTaskPage({ searchParams }: PageProps<"/tasks/new">) {
  const ctx = await requireTenantPage("tasks.write");
  const sp = await searchParams;
  const customerId = typeof sp.customerId === "string" && /^[0-9a-f-]{36}$/i.test(sp.customerId) ? sp.customerId : null;
  const { members, customer } = await tenantTx(ctx, async (tx) => ({
    members: await listActiveMembers(tx, ctx.tenantId),
    customer: customerId
      ? ((await tx.select({ id: customers.id, fullName: customers.fullName }).from(customers).where(eq(customers.id, customerId)).limit(1))[0] ?? null)
      : null,
  }));
  return (
    <PageBody className="max-w-2xl">
      <PageHeader title="New follow-up task" />
      <TaskForm
        members={members.map((m) => ({ userId: m.userId, name: m.name }))}
        defaultCustomer={customer}
        currentUserId={ctx.user.id}
        canAssign={can(ctx.permissions, "tasks.assign")}
      />
    </PageBody>
  );
}
