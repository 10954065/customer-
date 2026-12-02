import type { Metadata } from "next";
import Link from "next/link";
import { ListChecks, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageBody, PageHeader } from "@/components/app/page-header";
import { can } from "@/lib/permissions";
import { listTasks } from "@/server/tasks/service";
import { requireTenantPage, tenantTx } from "@/server/tenancy/context";
import { TaskRow } from "./task-row";

export const metadata: Metadata = { title: "Follow-up tasks" };

const VIEWS = [
  ["mine", "My tasks"],
  ["all", "All open"],
  ["overdue", "Overdue"],
  ["completed", "Completed"],
] as const;

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const ctx = await requireTenantPage("tasks.read");
  const sp = await searchParams;
  const profile = ctx.profile!;
  const canSeeAll = can(ctx.permissions, "tasks.assign") || can(ctx.permissions, "customers.read_all");
  const requested = (Array.isArray(sp.view) ? sp.view[0] : sp.view) as (typeof VIEWS)[number][0] | undefined;
  const view = requested && VIEWS.some(([v]) => v === requested) ? requested : "mine";
  const result = await tenantTx(ctx, (tx) =>
    listTasks(tx, { view, userId: ctx.user.id, restrictToUserId: canSeeAll ? undefined : ctx.user.id }),
  );
  const now = Date.now();
  const fmt = new Intl.DateTimeFormat(profile.locale, { dateStyle: "medium", timeStyle: "short", timeZone: profile.timezone });

  return (
    <PageBody className="max-w-4xl">
      <PageHeader
        title="Follow-up tasks"
        description="Calls, visits and check-ins your team needs to do. Automations can create tasks for you."
        actions={
          can(ctx.permissions, "tasks.write") && (
            <Button asChild size="sm">
              <Link href="/tasks/new">
                <Plus /> New task
              </Link>
            </Button>
          )
        }
      />
      <nav className="flex flex-wrap gap-1 rounded-lg border bg-card p-1" aria-label="Task views">
        {VIEWS.filter(([v]) => canSeeAll || v !== "all").map(([v, label]) => (
          <Link
            key={v}
            href={`/tasks?view=${v}`}
            aria-current={view === v ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 text-sm ${view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {result.rows.length === 0 ? (
        <EmptyState icon={ListChecks} title="Nothing here" description={view === "overdue" ? "No overdue follow-ups. Nice work." : "No tasks in this view yet."} />
      ) : (
        <ul className="space-y-2">
          {result.rows.map(({ task, customerName, assigneeName }) => (
            <TaskRow
              key={task.id}
              id={task.id}
              title={task.title}
              description={task.description}
              status={task.status}
              priority={task.priority}
              due={task.dueAt ? fmt.format(task.dueAt) : null}
              isOverdue={!!task.dueAt && task.dueAt.getTime() < now}
              customer={task.customerId && customerName ? { id: task.customerId, name: customerName } : null}
              assignee={assigneeName}
              recurring={!!task.recurrence}
              outcome={task.outcome}
            />
          ))}
        </ul>
      )}
    </PageBody>
  );
}
