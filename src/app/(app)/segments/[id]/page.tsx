import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { listCustomFields, listTags } from "@/server/customers/query";
import { getSegment, parseRules } from "@/server/segments/service";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";
import { SegmentBuilder } from "../segment-builder";

export const metadata: Metadata = { title: "Edit segment" };

export default async function EditSegmentPage({ params }: PageProps<"/segments/[id]">) {
  const ctx = await requireTenantPage("segments.write");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await tenantTx(ctx, async (tx) => {
    const seg = await getSegment(tx, id);
    if (!seg) return null;
    return { seg, fields: await listCustomFields(tx), tagRows: await listTags(tx) };
  });
  if (!data) notFound();
  return (
    <PageBody>
      <PageHeader title={`Edit “${data.seg.name}”`} description="Saving re-evaluates membership immediately." />
      <SegmentBuilder
        segmentId={data.seg.id}
        initial={{ name: data.seg.name, description: data.seg.description ?? "", rules: parseRules(data.seg.rules) }}
        customFields={data.fields.map((f) => ({ key: f.key, label: f.label }))}
        tagNames={data.tagRows.map((t) => t.name)}
      />
    </PageBody>
  );
}
