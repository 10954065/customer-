import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";
import { CustomerForm } from "../customer-form";
import { loadCustomerFormData } from "../form-data";

export const metadata: Metadata = { title: "Add customer" };

export default async function NewCustomerPage() {
  const ctx = await requireTenantPage("customers.write");
  const data = await tenantTx(ctx, (tx) => loadCustomerFormData(tx, ctx.tenantId));
  return (
    <PageBody className="max-w-3xl">
      <PageHeader title="Add customer" description="Only the name and a way to contact them are required." />
      <CustomerForm mode="create" defaultCountry={ctx.profile!.country} {...data} />
    </PageBody>
  );
}
