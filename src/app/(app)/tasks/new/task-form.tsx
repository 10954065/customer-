"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { CustomerPicker, type PickedCustomer } from "@/components/app/customer-picker";
import { createTaskAction } from "../actions";

export function TaskForm({
  members,
  defaultCustomer,
  currentUserId,
  canAssign,
}: {
  members: { userId: string; name: string }[];
  defaultCustomer: PickedCustomer | null;
  currentUserId: string;
  canAssign: boolean;
}) {
  const router = useRouter();
  const [customer, setCustomer] = useState<PickedCustomer | null>(defaultCustomer);
  const [isPending, startTransition] = useTransition();

  function onSubmit(f: FormData) {
    const recurEvery = Number(f.get("recurEvery") || 0);
    startTransition(async () => {
      const res = await createTaskAction({
        title: String(f.get("title") ?? ""),
        description: String(f.get("description") ?? "") || null,
        customerId: customer?.id ?? null,
        priority: String(f.get("priority")) as "medium",
        dueAt: f.get("dueAt") ? new Date(String(f.get("dueAt"))) : null,
        assignedToUserId: String(f.get("assignedToUserId") ?? "") || null,
        recurrence: recurEvery > 0 ? { every: recurEvery, unit: String(f.get("recurUnit")) as "week" } : null,
      });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Task created.");
      router.push(customer ? `/customers/${customer.id}` : "/tasks");
      router.refresh();
    });
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <form action={onSubmit} className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="title">What needs to happen?</Label>
            <Input id="title" name="title" required minLength={2} maxLength={200} placeholder="e.g. Call to check on last week's order" />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="customer">Customer (optional)</Label>
            <CustomerPicker id="customer" value={customer} onChange={setCustomer} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="dueAt">Due</Label>
            <Input id="dueAt" name="dueAt" type="datetime-local" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="priority">Priority</Label>
            <NativeSelect id="priority" name="priority" defaultValue="medium">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="assignedToUserId">Assign to</Label>
            <NativeSelect id="assignedToUserId" name="assignedToUserId" defaultValue={currentUserId} disabled={!canAssign}>
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </NativeSelect>
            {!canAssign && <input type="hidden" name="assignedToUserId" value={currentUserId} />}
          </div>
          <div className="space-y-2">
            <Label>Repeat</Label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">every</span>
              <Input name="recurEvery" type="number" min={0} max={365} defaultValue={0} className="w-20" aria-label="Repeat interval (0 = never)" />
              <NativeSelect name="recurUnit" defaultValue="week" aria-label="Repeat unit">
                <option value="day">days</option>
                <option value="week">weeks</option>
                <option value="month">months</option>
              </NativeSelect>
            </div>
            <p className="text-xs text-muted-foreground">0 means the task does not repeat.</p>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="description">Notes</Label>
            <Textarea id="description" name="description" rows={3} />
          </div>
          <div className="flex justify-end sm:col-span-2">
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="animate-spin" />} Create task
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
