import type { Metadata } from "next";
import Link from "next/link";
import { Plus, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageBody, PageHeader } from "@/components/app/page-header";
import { can } from "@/lib/permissions";
import { listSegments } from "@/server/segments/service";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";
import { SegmentRowActions } from "./segment-row-actions";

export const metadata: Metadata = { title: "Customer segments" };

export default async function SegmentsPage() {
  const ctx = await requireTenantPage("segments.read");
  const profile = ctx.profile!;
  const rows = await tenantTx(ctx, (tx) => listSegments(tx));
  const canWrite = can(ctx.permissions, "segments.write");
  const fmt = (d: Date | null) =>
    d ? new Intl.DateTimeFormat(profile.locale, { dateStyle: "medium", timeStyle: "short", timeZone: profile.timezone }).format(d) : "never";

  return (
    <PageBody>
      <PageHeader
        title="Customer segments"
        description="Groups of customers defined by rules. Membership updates automatically as customer data changes, and segments can be used in campaigns and automations."
        actions={
          canWrite && (
            <Button asChild size="sm">
              <Link href="/segments/new">
                <Plus /> New segment
              </Link>
            </Button>
          )
        }
      />
      {rows.length === 0 ? (
        <EmptyState icon={UsersRound} title="No segments yet" description="Create a segment to group customers by behaviour, status, tags or custom fields." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((s) => (
            <div key={s.id} className="group flex flex-col rounded-xl border bg-card p-5 transition-shadow hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Link href={`/segments/${s.id}`} className="font-semibold hover:text-primary">
                    {s.name}
                  </Link>
                  {s.isSystem && (
                    <Badge variant="outline" className="ml-2 align-middle text-[10px]">
                      Starter
                    </Badge>
                  )}
                </div>
                <SegmentRowActions id={s.id} canWrite={canWrite} isSystem={s.isSystem} />
              </div>
              {s.description && <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>}
              <div className="mt-auto flex items-end justify-between pt-5">
                <div>
                  <p className="text-3xl font-semibold tabular-nums">{s.memberCount.toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground">customers · updated {fmt(s.lastEvaluatedAt)}</p>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href={`/customers?segment=${s.id}`}>View</Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </PageBody>
  );
}
