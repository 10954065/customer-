"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { NativeSelect } from "@/components/ui/native-select";
import { customerInputSchema, type CustomerInput } from "@/lib/validation/customer";
import type { CountryOption } from "@/lib/reference-data";
import { createCustomerAction, updateCustomerAction } from "./actions";

export type FieldDef = {
  key: string;
  label: string;
  type: "text" | "number" | "date" | "boolean" | "select" | "multi_select";
  options: string[] | null;
  isRequired: boolean;
};

type Props = {
  mode: "create" | "edit";
  customerId?: string;
  defaults?: Partial<CustomerInput>;
  fieldDefs: FieldDef[];
  existingTags: string[];
  members: { userId: string; name: string }[];
  countries: CountryOption[];
  defaultCountry: string;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function Err({ msg }: { msg?: string }) {
  return msg ? <p className="text-sm text-destructive">{msg}</p> : null;
}

export function CustomerForm({ mode, customerId, defaults, fieldDefs, existingTags, members, countries, defaultCountry }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [duplicate, setDuplicate] = useState<{ id: string; name: string } | null>(null);
  const [tagDraft, setTagDraft] = useState("");
  const form = useForm<CustomerInput>({
    resolver: zodResolver(customerInputSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      phone: "",
      email: "",
      country: defaultCountry,
      category: "",
      source: "",
      assignedToUserId: "",
      tags: [],
      customFields: {},
      smsMarketingConsent: "unknown",
      note: "",
      allowDuplicate: false,
      ...defaults,
    },
  });
  const { register, formState, watch, setValue, setError } = form;
  const errors = formState.errors;
  const tags = watch("tags") ?? [];

  function addTag(name: string) {
    const clean = name.trim();
    if (!clean || tags.some((t) => t.toLowerCase() === clean.toLowerCase())) return;
    setValue("tags", [...tags, clean], { shouldDirty: true });
    setTagDraft("");
  }

  function submit(values: CustomerInput, allowDuplicate = false) {
    startTransition(async () => {
      const payload = { ...values, allowDuplicate };
      const res = mode === "create" ? await createCustomerAction(payload) : await updateCustomerAction(customerId!, payload);
      if (!res.ok) {
        if (res.duplicateOf) {
          setDuplicate(res.duplicateOf);
          return;
        }
        for (const [field, msgs] of Object.entries(res.fieldErrors ?? {})) {
          setError(field as keyof CustomerInput, { message: msgs[0] });
        }
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Saved.");
      router.push(`/customers/${res.data.id}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={form.handleSubmit((v) => submit(v))} className="space-y-6" noValidate>
      {duplicate && (
        <Alert>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>
              A customer with this phone number or email already exists:{" "}
              <Link href={`/customers/${duplicate.id}`} className="font-medium text-primary underline">
                {duplicate.name}
              </Link>
              .
            </span>
            <Button type="button" size="sm" variant="outline" onClick={form.handleSubmit((v) => submit(v, true))}>
              Save anyway
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Contact details</CardTitle>
          <CardDescription>A name and either a phone number or an email are required.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="firstName">First name</Label>
            <Input id="firstName" aria-invalid={!!errors.firstName} {...register("firstName")} />
            <Err msg={errors.firstName?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="lastName">Last name</Label>
            <Input id="lastName" {...register("lastName")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" type="tel" placeholder="e.g. 024 412 3456 or +233…" aria-invalid={!!errors.phone} {...register("phone")} />
            <Err msg={errors.phone?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" aria-invalid={!!errors.email} {...register("email")} />
            <Err msg={errors.email?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="country">Country</Label>
            <NativeSelect id="country" {...register("country")}>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.callingCode})
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label>Birthday</Label>
            <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-2">
              <NativeSelect aria-label="Birthday month" {...register("birthMonth")}>
                <option value="">Month</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </NativeSelect>
              <Input aria-label="Birthday day" type="number" min={1} max={31} placeholder="Day" {...register("birthDay")} />
              <Input aria-label="Birth year (optional)" type="number" min={1900} max={2100} placeholder="Year" {...register("birthYear")} />
            </div>
            <Err msg={errors.birthDay?.message} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Relationship</CardTitle>
          <CardDescription>How this customer relates to your business.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="category">Category</Label>
            <Input id="category" placeholder="e.g. Wholesale, Regular" {...register("category")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="source">Source</Label>
            <Input id="source" placeholder="e.g. Walk-in, Instagram, Referral" {...register("source")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="assignedToUserId">Assigned to</Label>
            <NativeSelect id="assignedToUserId" {...register("assignedToUserId")}>
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="smsMarketingConsent">SMS marketing consent</Label>
            <NativeSelect id="smsMarketingConsent" {...register("smsMarketingConsent")}>
              <option value="unknown">Not recorded</option>
              <option value="granted">Customer agreed to receive promotions</option>
              <option value="withdrawn">Customer opted out</option>
            </NativeSelect>
            <p className="text-xs text-muted-foreground">Promotional SMS only goes to customers who have agreed.</p>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="tagDraft">Tags</Label>
            <div className="flex flex-wrap items-center gap-2 rounded-md border p-2">
              {tags.map((t) => (
                <Badge key={t} variant="secondary" className="gap-1">
                  {t}
                  <button
                    type="button"
                    aria-label={`Remove tag ${t}`}
                    onClick={() => setValue("tags", tags.filter((x) => x !== t), { shouldDirty: true })}
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
              <input
                id="tagDraft"
                list="existing-tags"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTag(tagDraft);
                  }
                }}
                onBlur={() => addTag(tagDraft)}
                placeholder={tags.length ? "" : "Type a tag and press Enter"}
                className="min-w-32 flex-1 bg-transparent text-sm outline-none"
              />
              <datalist id="existing-tags">
                {existingTags.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
          </div>
        </CardContent>
      </Card>

      {fieldDefs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Additional details</CardTitle>
            <CardDescription>Custom fields configured for your business.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            {fieldDefs.map((f) => {
              const name = `customFields.${f.key}` as const;
              return (
                <div key={f.key} className="space-y-2">
                  <Label htmlFor={name}>
                    {f.label}
                    {f.isRequired && <span className="text-destructive"> *</span>}
                  </Label>
                  {f.type === "select" && f.options?.length ? (
                    <NativeSelect id={name} {...register(name)}>
                      <option value="">—</option>
                      {f.options.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </NativeSelect>
                  ) : f.type === "boolean" ? (
                    <NativeSelect id={name} {...register(name)}>
                      <option value="">—</option>
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </NativeSelect>
                  ) : (
                    <Input
                      id={name}
                      type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
                      placeholder={f.type === "multi_select" ? "Comma-separated values" : undefined}
                      {...register(name)}
                    />
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {mode === "create" && (
        <Card>
          <CardHeader>
            <CardTitle>Note</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea rows={3} placeholder="Anything your team should know (optional)" {...register("note")} />
          </CardContent>
        </Card>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" />}
          {mode === "create" ? "Add customer" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
