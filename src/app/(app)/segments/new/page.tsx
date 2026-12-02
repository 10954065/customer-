import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { cond, and } from "@/lib/segments/rules";
import { listCustomFields, listTags } from "@/server/customers/query";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";
import { SegmentBuilder } from "../segment-builder";

export const metadata: Metadata = { title: "New segment" };

export default async function NewSegmentPage() {
  const ctx = await requireTenantPage("segments.write");
  const [fields, tagRows] = await tenantTx(ctx, async (tx) => [await listCustomFields(tx), await listTags(tx)] as const);
  return (
    <PageBody>
      <PageHeader title="New segment" description="Combine conditions with ALL (and) or ANY (or). Nest a group for more complex audiences." />
      <SegmentBuilder
        segmentId={null}
        initial={{ name: "", description: "", rules: and(cond("last_purchase_days_ago", "gte", 30)) }}
        customFields={fields.map((f) => ({ key: f.key, label: f.label }))}
        tagNames={tagRows.map((t) => t.name)}
      />
    </PageBody>
  );
}
