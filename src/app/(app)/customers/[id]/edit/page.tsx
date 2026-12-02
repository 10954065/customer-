import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { customers, customerTags, tags } from "@/db/schema";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { assertCustomerVisible } from "@/server/customers/access";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";
import { CustomerForm } from "../../customer-form";
import { loadCustomerFormData } from "../../form-data";

export const metadata: Metadata = { title: "Edit customer" };

export default async function EditCustomerPage({ params }: PageProps<"/customers/[id]/edit">) {
  const ctx = await requireTenantPage("customers.write");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const result = await tenantTx(ctx, async (tx) => {
    const [c] = await tx.select().from(customers).where(eq(customers.id, id)).limit(1);
    if (!c || c.lifecycle !== "active") return null;
    await assertCustomerVisible(tx, ctx, id);
    const tagRows = await tx.select({ name: tags.name }).from(customerTags).innerJoin(tags, eq(tags.id, customerTags.tagId)).where(eq(customerTags.customerId, id));
    return { c, tagNames: tagRows.map((t) => t.name), data: await loadCustomerFormData(tx, ctx.tenantId) };
  });
  if (!result) notFound();
  const { c, tagNames, data } = result;
  const customFields = Object.fromEntries(
    Object.entries(c.customFields).map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : v === null || v === undefined ? "" : String(v)]),
  );
  return (
    <PageBody className="max-w-3xl">
      <PageHeader title={`Edit ${c.fullName}`} />
      <CustomerForm
        mode="edit"
        customerId={c.id}
        defaultCountry={ctx.profile!.country}
        defaults={{
          firstName: c.firstName ?? "",
          lastName: c.lastName ?? "",
          fullName: c.firstName || c.lastName ? "" : c.fullName,
          phone: c.phone ?? "",
          email: c.email ?? "",
          country: c.country ?? ctx.profile!.country,
          birthMonth: c.birthMonth ?? undefined,
          birthDay: c.birthDay ?? undefined,
          birthYear: c.birthYear ?? undefined,
          category: c.category ?? "",
          source: c.source ?? "",
          assignedToUserId: c.assignedToUserId ?? "",
          tags: tagNames,
          customFields,
          smsMarketingConsent: c.smsMarketingConsent as "granted" | "withdrawn" | "unknown",
        }}
        {...data}
      />
    </PageBody>
  );
}
