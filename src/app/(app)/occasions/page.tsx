import type { Metadata } from "next";
import Link from "next/link";
import { Cake, Heart, PartyPopper, Sparkles, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageBody, PageHeader } from "@/components/app/page-header";
import { listUpcomingOccasions, OCCASION_LABELS } from "@/server/occasions/service";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";

export const metadata: Metadata = { title: "Birthdays & occasions" };

const ICON = { birthday: Cake, wedding_anniversary: Heart, customer_anniversary: PartyPopper, first_purchase_anniversary: PartyPopper, membership_anniversary: PartyPopper, custom: Sparkles } as const;

export default async function OccasionsPage({ searchParams }: PageProps<"/occasions">) {
  const ctx = await requireTenantPage("customers.read_all");
  const sp = await searchParams;
  const days = [7, 30, 60].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const profile = ctx.profile!;
  const all = await tenantTx(ctx, (tx) => listUpcomingOccasions(tx, profile.timezone, days));
  const when = (n: number) => (n === 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`);
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  return (
    <PageBody className="max-w-5xl">
      <PageHeader
        title="Birthdays & occasions"
        description={`Birthdays, anniversaries and special dates coming up, based on your business timezone (${profile.timezone.replaceAll("_", " ")}).`}
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/automations/new?template=birthday_greeting">
              <Workflow /> Automate birthday messages
            </Link>
          </Button>
        }
      />
      <nav className="flex gap-1 rounded-lg border bg-card p-1 text-sm" aria-label="Range">
        {[7, 30, 60].map((d) => (
          <Link key={d} href={`/occasions?days=${d}`} className={`rounded-md px-3 py-1.5 ${days === d ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>
            Next {d} days
          </Link>
        ))}
      </nav>
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        {all.length === 0 ? (
          <EmptyState icon={Cake} title="No occasions in this period" description="Add birthdays and important dates to customer profiles to see them here." />
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {all.map((o, i) => {
              const Icon = ICON[o.kind];
              return (
                <li key={`${o.customerId}-${o.kind}-${i}`} className="flex items-center gap-4 p-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/customers/${o.customerId}`} className="font-medium hover:underline">
                      {o.customerName}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {o.label}
                      {o.years ? ` · ${o.kind === "birthday" ? `turns ${o.years}` : `${o.years} year${o.years === 1 ? "" : "s"}`}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium">{when(o.inDays)}</p>
                    <p className="text-xs text-muted-foreground">
                      {o.day} {MONTHS[o.month - 1]}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Card className="self-start">
          <CardHeader>
            <CardTitle className="text-base">Summary</CardTitle>
            <CardDescription>Next {days} days</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {Object.entries(OCCASION_LABELS).map(([k, label]) => {
              const n = all.filter((o) => o.kind === k).length;
              return n > 0 ? (
                <div key={k} className="flex justify-between">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-medium tabular-nums">{n}</span>
                </div>
              ) : null;
            })}
            <p className="pt-2 text-xs text-muted-foreground">
              Occasion messages are sent by automations at your configured local send time, once per occasion per year, and only with the right consent.
            </p>
          </CardContent>
        </Card>
      </div>
    </PageBody>
  );
}
