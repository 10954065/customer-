"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ListPlus, Loader2, MessageSquare, MoreHorizontal, Pencil, PhoneCall, ShoppingBag, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HEALTH_META, HEALTH_STATUSES } from "@/lib/health";
import { INTERACTION_TYPES } from "@/lib/validation/customer";
import {
  addNoteAction,
  archiveCustomerAction,
  logInteractionAction,
  recordTransactionAction,
  setHealthOverrideAction,
} from "../actions";

type Props = {
  customerId: string;
  customerName: string;
  currency: string;
  can: { write: boolean; delete: boolean; transactions: boolean; tasks: boolean; messages: boolean };
  hasOverride: boolean;
};

type DialogKind = "purchase" | "note" | "interaction" | "archive" | null;

function localDateTimeValue(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CustomerQuickActions({ customerId, customerName, currency, can, hasOverride }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState<DialogKind>(null);
  const [isPending, startTransition] = useTransition();

  function run(fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(res.error ?? "Something went wrong.");
        return;
      }
      toast.success(res.message ?? "Saved.");
      setOpen(null);
      router.refresh();
    });
  }

  function onPurchase(form: FormData) {
    run(() =>
      recordTransactionAction({
        customerId,
        kind: String(form.get("kind")) as "purchase",
        amount: Number(form.get("amount")),
        occurredAt: new Date(String(form.get("occurredAt"))),
        reference: String(form.get("reference") ?? "") || null,
        notes: String(form.get("notes") ?? "") || null,
      }),
    );
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {can.transactions && (
          <Button size="sm" onClick={() => setOpen("purchase")}>
            <ShoppingBag /> Record purchase
          </Button>
        )}
        {can.messages && (
          <Button size="sm" variant="outline" asChild>
            <Link href={`/messages/compose?customerId=${customerId}`}>
              <MessageSquare /> Send SMS
            </Link>
          </Button>
        )}
        {can.tasks && (
          <Button size="sm" variant="outline" asChild>
            <Link href={`/tasks/new?customerId=${customerId}`}>
              <ListPlus /> Follow-up task
            </Link>
          </Button>
        )}
        {can.write && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" aria-label="More actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem onSelect={() => setOpen("note")}>
                <StickyNote className="size-4" /> Add note
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setOpen("interaction")}>
                <PhoneCall className="size-4" /> Log interaction
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/customers/${customerId}/edit`}>
                  <Pencil className="size-4" /> Edit details &amp; tags
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs text-muted-foreground">Override status</DropdownMenuLabel>
              {HEALTH_STATUSES.map((h) => (
                <DropdownMenuItem key={h} onSelect={() => run(() => setHealthOverrideAction(customerId, h))}>
                  {HEALTH_META[h].label}
                </DropdownMenuItem>
              ))}
              {hasOverride && (
                <DropdownMenuItem onSelect={() => run(() => setHealthOverrideAction(customerId, null))}>
                  Use automatic status
                </DropdownMenuItem>
              )}
              {can.delete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive" onSelect={() => setOpen("archive")}>
                    Archive customer
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <Dialog open={open === "purchase"} onOpenChange={(o) => setOpen(o ? "purchase" : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record a transaction</DialogTitle>
            <DialogDescription>Recorded transactions drive purchase history, lifetime value and retention status.</DialogDescription>
          </DialogHeader>
          <form action={onPurchase} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="kind">Type</Label>
              <NativeSelect id="kind" name="kind" defaultValue="purchase">
                <option value="purchase">Purchase</option>
                <option value="service">Service</option>
                <option value="booking">Booking</option>
                <option value="refund">Refund</option>
              </NativeSelect>
            </div>
            <div className="space-y-2">
              <Label htmlFor="amount">Amount ({currency})</Label>
              <Input id="amount" name="amount" type="number" step="0.01" min="0" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="occurredAt">Date</Label>
              <Input id="occurredAt" name="occurredAt" type="datetime-local" defaultValue={localDateTimeValue()} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reference">Reference</Label>
              <Input id="reference" name="reference" placeholder="Receipt no. (optional)" />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea id="notes" name="notes" rows={2} placeholder="What was bought (optional)" />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="animate-spin" />} Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={open === "note"} onOpenChange={(o) => setOpen(o ? "note" : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a note</DialogTitle>
          </DialogHeader>
          <form action={(f) => run(() => addNoteAction({ customerId, body: String(f.get("body") ?? "") }))} className="space-y-4">
            <Textarea name="body" rows={4} required maxLength={5000} aria-label="Note" />
            <DialogFooter>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="animate-spin" />} Save note
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={open === "interaction"} onOpenChange={(o) => setOpen(o ? "interaction" : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log an interaction</DialogTitle>
            <DialogDescription>Record a call, visit or conversation with {customerName}.</DialogDescription>
          </DialogHeader>
          <form
            action={(f) =>
              run(() =>
                logInteractionAction({
                  customerId,
                  interactionType: String(f.get("type")) as (typeof INTERACTION_TYPES)[number],
                  summary: String(f.get("summary") ?? ""),
                  occurredAt: new Date(String(f.get("occurredAt"))),
                }),
              )
            }
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="space-y-2">
              <Label htmlFor="type">Type</Label>
              <NativeSelect id="type" name="type" defaultValue="call">
                {INTERACTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t[0].toUpperCase() + t.slice(1)}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ioccurred">When</Label>
              <Input id="ioccurred" name="occurredAt" type="datetime-local" defaultValue={localDateTimeValue()} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="summary">Summary</Label>
              <Textarea id="summary" name="summary" rows={3} required minLength={2} />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="animate-spin" />} Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={open === "archive"} onOpenChange={(o) => setOpen(o ? "archive" : null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive {customerName}?</AlertDialogTitle>
            <AlertDialogDescription>
              Archived customers are hidden from lists and never receive messages. Their purchase and activity history is kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                startTransition(async () => {
                  const res = await archiveCustomerAction(customerId);
                  if (!res.ok) {
                    toast.error(res.error);
                    return;
                  }
                  toast.success("Customer archived.");
                  router.push("/customers");
                  router.refresh();
                })
              }
            >
              Archive
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
