import type { Metadata } from "next";
import Link from "next/link";
import { Download, Search, Upload, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageBody, PageHeader } from "@/components/app/page-header";
import { HealthBadge } from "@/components/app/health-badge";
import { HEALTH_META, HEALTH_STATUSES } from "@/lib/health";
import { formatPhoneForDisplay } from "@/lib/phone";
import { formatMoney } from "@/lib/reference-data";
import { can } from "@/lib/permissions";
import { listCustomers, listTags } from "@/server/customers/query";
import { listSegments } from "@/server/segments/service";
import { canSeeAllCustomers, requireTenantPage, tenantTx } from "@/server/tenancy/context";

export const metadata: Metadata = { title: "Customers" };

function str(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const ctx = await requireTenantPage("customers.read");
  const sp = await searchParams;
  const profile = ctx.profile!;
  const filters = {
    q: str(sp.q),
    health: str(sp.health),
    tagId: str(sp.tag),
    segmentId: str(sp.segment),
    sort: str(sp.sort),
    page: Number(str(sp.page) ?? 1) || 1,
    restrictToUserId: canSeeAllCustomers(ctx) ? undefined : ctx.user.id,
  };
  const [result, tagList, segmentList] = await tenantTx(ctx, async (tx) => [
    await listCustomers(tx, filters),
    await listTags(tx),
    await listSegments(tx),
  ] as const);

  const isFiltered = !!(filters.q || filters.health || filters.tagId || filters.segmentId);
  const qs = (page: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: filters.q, health: filters.health, tag: filters.tagId, segment: filters.segmentId, sort: filters.sort })) {
      if (v) p.set(k, v);
    }
    p.set("page", String(page));
    return `/customers?${p.toString()}`;
  };

  return (
    <PageBody>
      <PageHeader
        title="Customers"
        description={`${result.total.toLocaleString()} ${isFiltered ? "matching" : "active"} customer${result.total === 1 ? "" : "s"}${canSeeAllCustomers(ctx) ? "" : " assigned to you"}.`}
        actions={
          <>
            {can(ctx.permissions, "customers.export") && (
              <Button asChild variant="outline" size="sm">
                <a href="/api/customers/export">
                  <Download /> Export CSV
                </a>
              </Button>
            )}
            {can(ctx.permissions, "customers.merge") && (
              <Button asChild variant="ghost" size="sm">
                <Link href="/customers/duplicates">Duplicates</Link>
              </Button>
            )}
            {can(ctx.permissions, "customers.import") && (
              <Button asChild variant="outline" size="sm">
                <Link href="/customers/import">
                  <Upload /> Import
                </Link>
              </Button>
            )}
            {can(ctx.permissions, "customers.write") && (
              <Button asChild size="sm">
                <Link href="/customers/new">
                  <UserPlus /> Add customer
                </Link>
              </Button>
            )}
          </>
        }
      />

      <form className="grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]" role="search">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={filters.q} placeholder="Search name, phone or email" className="pl-9" aria-label="Search customers" />
        </div>
        <NativeSelect name="health" defaultValue={filters.health ?? ""} aria-label="Status">
          <option value="">All statuses</option>
          {HEALTH_STATUSES.map((h) => (
            <option key={h} value={h}>
              {HEALTH_META[h].label}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="tag" defaultValue={filters.tagId ?? ""} aria-label="Tag">
          <option value="">All tags</option>
          {tagList.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="segment" defaultValue={filters.segmentId ?? ""} aria-label="Segment">
          <option value="">All segments</option>
          {segmentList.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="sort" defaultValue={filters.sort ?? "newest"} aria-label="Sort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="name">Name A–Z</option>
          <option value="value">Highest value</option>
          <option value="last_purchase">Recent purchase</option>
        </NativeSelect>
        <div className="flex gap-2">
          <Button type="submit" variant="secondary" className="flex-1">
            Apply
          </Button>
          {isFiltered && (
            <Button asChild variant="ghost">
              <Link href="/customers">Clear</Link>
            </Button>
          )}
        </div>
      </form>

      {result.rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title={isFiltered ? "No customers match these filters" : "No customers yet"}
          description={
            isFiltered
              ? "Try a different search or clear the filters."
              : "Add your first customer or import an existing list from a CSV or Excel file."
          }
          action={
            !isFiltered && can(ctx.permissions, "customers.write") ? (
              <div className="flex gap-2">
                <Button asChild>
                  <Link href="/customers/new">Add customer</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/customers/import">Import customers</Link>
                </Button>
              </div>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Customer</TableHead>
                <TableHead className="hidden md:table-cell">Phone</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Purchases</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Total value</TableHead>
                <TableHead className="hidden xl:table-cell">Last purchase</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.map((c) => (
                <TableRow key={c.id} className="group">
                  <TableCell>
                    <Link href={`/customers/${c.id}`} className="font-medium group-hover:text-primary group-hover:underline">
                      {c.fullName}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {c.email && <span className="text-xs text-muted-foreground">{c.email}</span>}
                      {c.tags.slice(0, 3).map((t) => (
                        <Badge key={t.name} variant="secondary" className="text-[10px]">
                          {t.name}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">{formatPhoneForDisplay(c.phone)}</TableCell>
                  <TableCell>
                    <HealthBadge status={c.health} />
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">{c.totalPurchases}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {formatMoney(c.totalValue, profile.currency, profile.locale)}
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground xl:table-cell">
                    {c.lastPurchaseAt
                      ? new Intl.DateTimeFormat(profile.locale, { dateStyle: "medium", timeZone: profile.timezone }).format(c.lastPurchaseAt)
                      : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex items-center justify-between border-t px-4 py-3 text-sm">
            <span className="text-muted-foreground">
              Page {result.page} of {result.pageCount}
            </span>
            <div className="flex gap-2">
              <Button asChild variant="outline" size="sm" aria-disabled={result.page <= 1} className={result.page <= 1 ? "pointer-events-none opacity-50" : ""}>
                <Link href={qs(result.page - 1)}>Previous</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="sm"
                aria-disabled={result.page >= result.pageCount}
                className={result.page >= result.pageCount ? "pointer-events-none opacity-50" : ""}
              >
                <Link href={qs(result.page + 1)}>Next</Link>
              </Button>
            </div>
          </div>
        </div>
      )}
    </PageBody>
  );
}
