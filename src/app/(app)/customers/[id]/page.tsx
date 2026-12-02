import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Cake,
  CalendarDays,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShoppingBag,
  Sparkles,
  StickyNote,
  UserRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageBody } from "@/components/app/page-header";
import { HealthBadge } from "@/components/app/health-badge";
import { can } from "@/lib/permissions";
import { formatPhoneForDisplay } from "@/lib/phone";
import { countryName, formatMoney } from "@/lib/reference-data";
import { assertCustomerVisible } from "@/server/customers/access";
import { getCustomerProfile } from "@/server/customers/query";
import { listCustomerTransactions } from "@/server/customers/transactions";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";
import { CustomerQuickActions } from "./quick-actions";

export const metadata: Metadata = { title: "Customer" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EVENT_ICONS: Record<string, typeof ShoppingBag> = {
  purchase: ShoppingBag,
  refund: ShoppingBag,
  note: StickyNote,
  message: MessageSquare,
  interaction: Phone,
};

export default async function CustomerProfilePage({ params }: PageProps<"/customers/[id]">) {
  const ctx = await requireTenantPage("customers.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const profile = ctx.profile!;
  const data = await tenantTx(ctx, async (tx) => {
    const p = await getCustomerProfile(tx, id, ctx.tenantId);
    if (!p || p.customer.lifecycle !== "active") return null;
    await assertCustomerVisible(tx, ctx, id);
    return { ...p, transactions: await listCustomerTransactions(tx, id) };
  });
  if (!data) notFound();
  const { customer: c, tags, notes, timeline, fieldDefs, assignee, transactions } = data;
  const status = c.healthOverride ?? c.health;
  const dt = (d: Date) => new Intl.DateTimeFormat(profile.locale, { dateStyle: "medium", timeStyle: "short", timeZone: profile.timezone }).format(d);
  const d = (d: Date) => new Intl.DateTimeFormat(profile.locale, { dateStyle: "medium", timeZone: profile.timezone }).format(d);
  const money = (v: string | number) => formatMoney(v, profile.currency, profile.locale);

  return (
    <PageBody>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-accent text-xl font-semibold text-accent-foreground">
            {c.fullName.slice(0, 1).toUpperCase()}
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">{c.fullName}</h1>
              <HealthBadge status={status} />
              {c.healthOverride && <Badge variant="outline">Manually set</Badge>}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {c.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="size-3.5" /> {formatPhoneForDisplay(c.phone)}
                </span>
              )}
              {c.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="size-3.5" /> {c.email}
                </span>
              )}
              {c.country && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" /> {countryName(c.country)}
                </span>
              )}
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {tags.map((t) => (
                  <Badge key={t.id} variant="secondary">
                    {t.name}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>
        <CustomerQuickActions
          customerId={c.id}
          customerName={c.fullName}
          currency={profile.currency}
          hasOverride={!!c.healthOverride}
          can={{
            write: can(ctx.permissions, "customers.write"),
            delete: can(ctx.permissions, "customers.delete"),
            transactions: can(ctx.permissions, "transactions.write"),
            tasks: can(ctx.permissions, "tasks.write"),
            messages: can(ctx.permissions, "messages.send"),
          }}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Lifetime value", value: money(c.totalValue) },
          { label: "Purchases", value: c.totalPurchases.toLocaleString() },
          { label: "Last purchase", value: c.lastPurchaseAt ? d(c.lastPurchaseAt) : "None yet" },
          { label: "Buys every", value: c.purchaseFrequencyDays ? `${Math.round(Number(c.purchaseFrequencyDays))} days` : "—" },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-4">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{s.label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{s.value}</p>
          </div>
        ))}
      </div>

      {c.healthReason && (
        <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-accent/40 p-4 text-sm">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>
            <span className="font-medium">Why this status: </span>
            {c.healthOverride ? "Set manually by your team. " : ""}
            {c.healthReason}
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Tabs defaultValue="timeline">
          <TabsList>
            <TabsTrigger value="timeline">Timeline</TabsTrigger>
            <TabsTrigger value="purchases">Purchases ({transactions.length})</TabsTrigger>
            <TabsTrigger value="notes">Notes ({notes.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="timeline">
            <Card>
              <CardContent className="pt-6">
                {timeline.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No activity yet.</p>
                ) : (
                  <ol className="relative space-y-5 border-l pl-6">
                    {timeline.map((e) => {
                      const Icon = EVENT_ICONS[e.kind] ?? UserRound;
                      return (
                        <li key={e.id} className="relative">
                          <span className="absolute top-0.5 -left-[33px] flex size-5 items-center justify-center rounded-full border bg-background">
                            <Icon className="size-3 text-muted-foreground" />
                          </span>
                          <p className="text-sm">{e.summary}</p>
                          <p className="text-xs text-muted-foreground">
                            {dt(e.occurredAt)}
                            {e.interactionType ? ` · ${e.interactionType}` : ""}
                          </p>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="purchases">
            <Card>
              <CardContent className="divide-y pt-2">
                {transactions.length === 0 ? (
                  <p className="py-4 text-sm text-muted-foreground">No transactions recorded yet.</p>
                ) : (
                  transactions.map((t) => (
                    <div key={t.id} className="flex items-center justify-between py-3 text-sm">
                      <div>
                        <p className="font-medium capitalize">{t.kind}</p>
                        <p className="text-xs text-muted-foreground">
                          {dt(t.occurredAt)}
                          {t.reference ? ` · ${t.reference}` : ""}
                          {t.notes ? ` · ${t.notes}` : ""}
                        </p>
                      </div>
                      <span className={`font-medium tabular-nums ${t.kind === "refund" ? "text-destructive" : ""}`}>
                        {t.kind === "refund" ? "−" : ""}
                        {money(t.amount)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="notes">
            <Card>
              <CardContent className="space-y-4 pt-6">
                {notes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No notes yet.</p>
                ) : (
                  notes.map((n) => (
                    <div key={n.id} className="rounded-lg border bg-muted/30 p-3">
                      <p className="text-sm whitespace-pre-wrap">{n.body}</p>
                      <p className="mt-2 text-xs text-muted-foreground">{dt(n.createdAt)}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Details</CardTitle>
              <CardDescription>Customer since {d(c.createdAt)}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Row icon={Cake} label="Birthday" value={c.birthMonth && c.birthDay ? `${c.birthDay} ${MONTHS[c.birthMonth - 1]}${c.birthYear ? ` ${c.birthYear}` : ""}` : "—"} />
              <Row icon={UserRound} label="Assigned to" value={assignee?.name ?? "Unassigned"} />
              <Row icon={CalendarDays} label="Last interaction" value={c.lastInteractionAt ? d(c.lastInteractionAt) : "—"} />
              <Row icon={MessageSquare} label="SMS marketing" value={{ granted: "Opted in", withdrawn: "Opted out", unknown: "Not recorded" }[c.smsMarketingConsent] ?? c.smsMarketingConsent} />
              {c.category && <Row label="Category" value={c.category} />}
              {c.source && <Row label="Source" value={c.source} />}
              {c.loyaltyPoints > 0 && <Row label="Loyalty points" value={c.loyaltyPoints.toLocaleString()} />}
            </CardContent>
          </Card>
          {fieldDefs.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Additional details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {fieldDefs.map((f) => {
                  const v = c.customFields[f.key];
                  const shown = v === undefined || v === null || v === "" ? "—" : Array.isArray(v) ? v.join(", ") : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v);
                  return <Row key={f.key} label={f.label} value={shown} />;
                })}
              </CardContent>
            </Card>
          )}
          <Link href={`/customers/${c.id}/edit`} className="block text-center text-sm text-primary hover:underline">
            Edit customer details
          </Link>
        </div>
      </div>
    </PageBody>
  );
}

function Row({ icon: Icon, label, value }: { icon?: typeof Cake; label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="inline-flex items-center gap-2 text-muted-foreground">
        {Icon && <Icon className="size-3.5" />}
        {label}
      </span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
