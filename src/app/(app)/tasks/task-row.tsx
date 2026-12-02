"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckCircle2, Circle, Repeat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { setTaskStatusAction } from "./actions";

const PRIORITY: Record<string, string> = {
  low: "bg-muted text-muted-foreground",
  medium: "bg-secondary text-secondary-foreground",
  high: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  urgent: "bg-destructive/15 text-destructive",
};

type Props = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  due: string | null;
  isOverdue: boolean;
  customer: { id: string; name: string } | null;
  assignee: string | null;
  recurring: boolean;
  outcome: string | null;
};

export function TaskRow(t: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState("");
  const [isPending, startTransition] = useTransition();
  const done = t.status === "completed" || t.status === "cancelled";

  function complete() {
    startTransition(async () => {
      const res = await setTaskStatusAction(t.id, "completed", outcome || undefined);
      if (!res.ok) return void toast.error(res.error);
      toast.success(t.recurring ? "Done — the next occurrence has been scheduled." : "Task completed.");
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <li className="flex items-start gap-3 rounded-xl border bg-card p-4">
      <button
        type="button"
        aria-label={done ? "Completed" : "Mark complete"}
        disabled={done || isPending}
        onClick={() => setOpen(true)}
        className="mt-0.5 text-muted-foreground transition-colors hover:text-primary disabled:cursor-default"
      >
        {done ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5" />}
      </button>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className={`font-medium ${done ? "text-muted-foreground line-through" : ""}`}>{t.title}</p>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${PRIORITY[t.priority]}`}>{t.priority}</span>
          {t.recurring && (
            <Badge variant="outline" className="gap-1 text-[11px]">
              <Repeat className="size-3" /> Recurring
            </Badge>
          )}
        </div>
        {t.description && <p className="text-sm text-muted-foreground">{t.description}</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {t.customer && (
            <Link href={`/customers/${t.customer.id}`} className="text-primary hover:underline">
              {t.customer.name}
            </Link>
          )}
          {t.due && <span className={t.isOverdue && !done ? "font-medium text-destructive" : ""}>{t.isOverdue && !done ? "Overdue · " : "Due "}{t.due}</span>}
          <span>{t.assignee ? `Assigned to ${t.assignee}` : "Unassigned"}</span>
          {t.outcome && <span>Outcome: {t.outcome}</span>}
        </div>
      </div>
      {!done && (
        <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
          Complete
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Complete “{t.title}”</DialogTitle>
            <DialogDescription>Record the outcome so your team knows what happened.</DialogDescription>
          </DialogHeader>
          <Textarea value={outcome} onChange={(e) => setOutcome(e.target.value)} rows={3} placeholder="e.g. Called — customer will visit on Saturday" aria-label="Outcome" />
          <DialogFooter>
            <Button onClick={complete} disabled={isPending}>
              Mark complete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}
