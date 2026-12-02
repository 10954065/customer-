import type { Metadata } from "next";
import Link from "next/link";
import { CopyCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageBody, PageHeader } from "@/components/app/page-header";
import { formatPhoneForDisplay } from "@/lib/phone";
import { findDuplicateGroups } from "@/server/customers/merge";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";
import { MergeButton } from "./merge-button";

export const metadata: Metadata = { title: "Possible duplicates" };

export default async function DuplicatesPage() {
  const ctx = await requireTenantPage("customers.merge");
  const groups = await tenantTx(ctx, (tx) => findDuplicateGroups(tx));
  return (
    <PageBody className="max-w-4xl">
      <PageHeader
        title="Possible duplicates"
        description="Customers that share a phone number or email. Merging keeps all purchases, messages, tasks and notes on the record you keep."
      />
      {groups.length === 0 ? (
        <EmptyState icon={CopyCheck} title="No duplicates found" description="Every active customer has a unique phone number and email." />
      ) : (
        groups.map((g) => (
          <Card key={`${g.matchOn}:${g.value}`}>
            <CardHeader>
              <CardTitle className="text-base">
                Same {g.matchOn}: {g.matchOn === "phone" ? formatPhoneForDisplay(g.value) : g.value}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {g.customers.map((c, i) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                  <div>
                    <Link href={`/customers/${c.id}`} className="font-medium hover:underline">
                      {c.fullName}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {c.totalPurchases} purchases · added {c.createdAt.toISOString().slice(0, 10)}
                    </p>
                  </div>
                  {i > 0 && <MergeButton primaryId={g.customers[0].id} primaryName={g.customers[0].fullName} secondaryId={c.id} secondaryName={c.fullName} />}
                  {i === 0 && <span className="text-xs text-muted-foreground">Oldest record (kept by default)</span>}
                </div>
              ))}
            </CardContent>
          </Card>
        ))
      )}
    </PageBody>
  );
}
