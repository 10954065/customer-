"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { rescheduleAppointmentAction, setAppointmentStatusAction } from "./actions";

const NEXT: Record<string, { status: string; label: string }[]> = {
  scheduled: [
    { status: "confirmed", label: "Mark confirmed" },
    { status: "completed", label: "Mark completed" },
    { status: "missed", label: "Mark missed" },
    { status: "cancelled", label: "Cancel" },
  ],
  confirmed: [
    { status: "completed", label: "Mark completed" },
    { status: "missed", label: "Mark missed" },
    { status: "cancelled", label: "Cancel" },
  ],
  missed: [],
};

export function AppointmentActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rescheduling, setRescheduling] = useState(false);
  const [when, setWhen] = useState("");
  const canReschedule = ["scheduled", "confirmed", "missed"].includes(status);
  const options = NEXT[status] ?? [];
  if (!options.length && !canReschedule) return null;

  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.message ?? "Updated.");
      setRescheduling(false);
      router.refresh();
    });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="ghost" className="size-8" aria-label="Appointment actions" disabled={isPending}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {options.map((o) => (
            <DropdownMenuItem key={o.status} onSelect={() => run(() => setAppointmentStatusAction(id, o.status))}>
              {o.label}
            </DropdownMenuItem>
          ))}
          {canReschedule && <DropdownMenuItem onSelect={() => setRescheduling(true)}>Reschedule…</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={rescheduling} onOpenChange={setRescheduling}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reschedule appointment</DialogTitle>
          </DialogHeader>
          <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} aria-label="New date and time" />
          <DialogFooter>
            <Button disabled={!when || isPending} onClick={() => run(() => rescheduleAppointmentAction(id, new Date(when).toISOString()))}>
              Reschedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
