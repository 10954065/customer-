import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Cake,
  CheckCircle2,
  Circle,
  ListChecks,
  ShoppingBag,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { HEALTH_META, HEALTH_STATUSES } from "@/lib/health";
import { formatMoney } from "@/lib/reference-data";
import { getOverviewStats, getSetupChecklist } from "@/server/analytics/overview";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";

export const metadata: Metadata = { title: "Overview" };

export default async function OverviewPage({ searchParams }: PageProps<"/overview">) {
  const ctx = await requireTenantPage();
  const params = await searchParams;
  const profile = ctx.profile!;
  const [stats, checklist] = await tenantTx(ctx, async (tx) => [
    await getOverviewStats(tx, profile.timezone),
    await getSetupChecklist(tx, ctx.tenantId),
  ] as const);

  const steps = [
    { done: checklist.hasCustomers, label: "Add or import your customers", href: "/customers" },
    { done: checklist.hasTransactions, label: "Record purchases so retention can be measured", href: "/customers" },
    { done: checklist.hasSmsProvider, label: "Connect your Arkesel or Hubtel SMS account", href: "/integrations" },
    { done: checklist.hasActiveAutomation, label: "Turn on your first automation", href: "/automations" },
    { done: checklist.hasTeam, label: "Invite your team", href: "/team" },
  ];
  const remaining = steps.filter((s) => !s.done).length;
  const atRisk = (stats.byHealth.at_risk ?? 0) + (stats.byHealth.inactive ?? 0);

  return (
    <PageBody>
      {params.denied === "1" && (
        <Alert variant="destructive">
          <AlertDescription>You don&apos;t have permission to open that page. Ask your workspace owner for access.</AlertDescription>
        </Alert>
      )}
      <PageHeader
        eyebrow={params.welcome === "1" ? "Your workspace is ready" : undefined}
        title={`Good to see you, ${ctx.user.name.split(" ")[0]}`}
        description={`Here's how ${profile.businessName}'s customer relationships look today.`}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Users}
          label="Total customers"
          value={stats.totalCustomers.toLocaleString()}
          hint={`${stats.newCustomers30d.toLocaleString()} added in the last 30 days`}
          href="/customers"
        />
        <StatCard
          icon={TrendingUp}
          label="Need attention"
          value={atRisk.toLocaleString()}
          hint="At-risk or inactive customers"
          tone={atRisk > 0 ? "warning" : "default"}
          href="/customers?health=at_risk"
        />
        <StatCard
          icon={ShoppingBag}
          label="Purchases (30 days)"
          value={stats.purchases30d.count.toLocaleString()}
          hint={`${formatMoney(stats.purchases30d.value, profile.currency, profile.locale)} recorded`}
        />
        <StatCard
          icon={ListChecks}
          label="Open follow-ups"
          value={stats.openTasks.toLocaleString()}
          hint={stats.overdueTasks > 0 ? `${stats.overdueTasks} overdue` : "Nothing overdue"}
          tone={stats.overdueTasks > 0 ? "danger" : "default"}
          href="/tasks"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Customer health</CardTitle>
            <CardDescription>
              Explainable statuses calculated from recorded purchases and interactions using your retention settings.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {stats.totalCustomers === 0 ? (
              <p className="text-sm text-muted-foreground">
                Health statuses appear once you add customers and record their purchases.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label="Customer health distribution">
                  {HEALTH_STATUSES.map((h) => {
                    const n = stats.byHealth[h] ?? 0;
                    if (!n) return null;
                    return (
                      <div
                        key={h}
                        className={HEALTH_META[h].className}
                        style={{ width: `${(n / stats.totalCustomers) * 100}%` }}
                        title={`${HEALTH_META[h].label}: ${n}`}
                      />
                    );
                  })}
                </div>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {HEALTH_STATUSES.map((h) => (
                    <li key={h}>
                      <Link
                        href={`/customers?health=${h}`}
                        className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-muted/60"
                      >
                        <span className="flex items-center gap-2">
                          <span className={`size-2.5 rounded-full ${HEALTH_META[h].className}`} />
                          {HEALTH_META[h].label}
                        </span>
                        <span className="font-medium tabular-nums">{(stats.byHealth[h] ?? 0).toLocaleString()}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          {remaining > 0 && (
            <Card className="border-primary/30 bg-accent/30">
              <CardHeader>
                <CardTitle>Get set up</CardTitle>
                <CardDescription>
                  {steps.length - remaining} of {steps.length} steps complete.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1">
                  {steps.map((s) => (
                    <li key={s.label}>
                      <Link
                        href={s.href}
                        className="group flex items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-background/70"
                      >
                        {s.done ? (
                          <CheckCircle2 className="size-4 text-success" />
                        ) : (
                          <Circle className="size-4 text-muted-foreground" />
                        )}
                        <span className={s.done ? "text-muted-foreground line-through" : ""}>{s.label}</span>
                        {!s.done && <ArrowRight className="ml-auto size-4 opacity-0 transition-opacity group-hover:opacity-100" />}
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Cake className="size-4 text-primary" /> Upcoming birthdays
                </CardTitle>
                <CardDescription>Next 7 days ({profile.timezone.replaceAll("_", " ")})</CardDescription>
              </div>
              <span className="text-2xl font-semibold tabular-nums">{stats.birthdaysNext7d}</span>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline" size="sm">
                <Link href="/occasions">View occasions</Link>
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <UserPlus className="size-4 text-primary" /> Repeat customers
                </CardTitle>
                <CardDescription>Customers with more than one recorded purchase</CardDescription>
              </div>
              <span className="text-2xl font-semibold tabular-nums">{stats.repeatCustomers}</span>
            </CardHeader>
          </Card>
        </div>
      </div>
    </PageBody>
  );
}
