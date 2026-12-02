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
import { createAppointmentAction } from "../actions";

export function AppointmentForm({ members, defaultCustomer }: { members: { userId: string; name: string }[]; defaultCustomer: PickedCustomer | null }) {
  const router = useRouter();
  const [customer, setCustomer] = useState<PickedCustomer | null>(defaultCustomer);
  const [isPending, startTransition] = useTransition();
  return (
    <Card>
      <CardContent className="pt-6">
        <form
          action={(f) =>
            startTransition(async () => {
              if (!customer) return void toast.error("Choose a customer.");
              const start = new Date(String(f.get("startsAt")));
              const minutes = Number(f.get("duration") || 0);
              const res = await createAppointmentAction({
                customerId: customer.id,
                title: String(f.get("title") ?? ""),
                startsAt: start,
                endsAt: minutes > 0 ? new Date(start.getTime() + minutes * 60_000) : null,
                staffUserId: String(f.get("staffUserId") ?? "") || null,
                notes: String(f.get("notes") ?? "") || null,
              });
              if (!res.ok) return void toast.error(res.error);
              toast.success("Appointment booked.");
              router.push("/appointments");
              router.refresh();
            })
          }
          className="grid gap-5 sm:grid-cols-2"
        >
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="cust">Customer</Label>
            <CustomerPicker id="cust" value={customer} onChange={setCustomer} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="title">Service / purpose</Label>
            <Input id="title" name="title" required minLength={2} placeholder="e.g. Hair braiding, Car service, Consultation" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="startsAt">Date &amp; time</Label>
            <Input id="startsAt" name="startsAt" type="datetime-local" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="duration">Duration (minutes)</Label>
            <Input id="duration" name="duration" type="number" min={0} max={1440} defaultValue={60} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="staffUserId">Staff member</Label>
            <NativeSelect id="staffUserId" name="staffUserId" defaultValue="">
              <option value="">Not assigned</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" name="notes" rows={3} />
          </div>
          <div className="flex justify-end sm:col-span-2">
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="animate-spin" />} Book appointment
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
