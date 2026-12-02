import "server-only";
import type { Tx } from "@/db/client";
import { COUNTRIES } from "@/lib/reference-data";
import { listCustomFields, listTags } from "@/server/customers/query";
import { listActiveMembers } from "@/server/team/query";
import type { FieldDef } from "./customer-form";

/** Shared server-side data for the customer create/edit forms. */
export async function loadCustomerFormData(tx: Tx, tenantId: string) {
  const [fields, tagRows, members] = [await listCustomFields(tx), await listTags(tx), await listActiveMembers(tx, tenantId)];
  return {
    fieldDefs: fields.map((f): FieldDef => ({ key: f.key, label: f.label, type: f.type, options: f.options, isRequired: f.isRequired })),
    existingTags: tagRows.map((t) => t.name),
    members: members.map((m) => ({ userId: m.userId, name: m.name })),
    countries: COUNTRIES,
  };
}
