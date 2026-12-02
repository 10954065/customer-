"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Building2, Globe2, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { INDUSTRIES, industryTemplate } from "@/lib/industries";
import { suggestedDefaultsFor, type CountryOption } from "@/lib/reference-data";
import {
  BUSINESS_SIZES,
  BUSINESS_SIZE_LABELS,
  onboardingSchema,
  type OnboardingInput,
} from "@/lib/validation/onboarding";
import { createWorkspaceAction } from "./actions";

function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-destructive">{message}</p>;
}

type Props = {
  defaultEmail: string;
  countries: CountryOption[];
  currencies: string[];
  timezones: string[];
};

export function OnboardingForm({ defaultEmail, countries, currencies, timezones }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const form = useForm<OnboardingInput>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      businessName: "",
      email: defaultEmail,
      phone: "",
      country: "",
      address: "",
      website: "",
      industry: "retail",
      customIndustry: "",
      size: "small",
      timezone: "UTC",
      currency: "",
      defaultChannel: "sms",
      description: "",
    },
  });
  const { register, formState, watch, setValue, setError } = form;
  const errors = formState.errors;
  const industry = watch("industry");
  const country = watch("country");
  // Browser timezone is only known on the client; apply it after hydration.
  useEffect(() => {
    if (!form.getFieldState("timezone").isDirty) setValue("timezone", browserTimezone());
  }, [form, setValue]);
  const callingCode = useMemo(() => countries.find((c) => c.code === country)?.callingCode, [country, countries]);
  const template = industry && industry !== "custom" ? industryTemplate(industry) : null;

  function onCountryChange(code: string) {
    setValue("country", code, { shouldValidate: true });
    if (!code) return;
    const suggestion = suggestedDefaultsFor(code);
    if (!form.getValues("currency")) setValue("currency", suggestion.currency);
    if (suggestion.timezone !== "UTC") setValue("timezone", suggestion.timezone);
  }

  function onSubmit(values: OnboardingInput) {
    startTransition(async () => {
      const result = await createWorkspaceAction(values);
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
          setError(field as keyof OnboardingInput, { message: messages[0] });
        }
        toast.error(result.error);
        return;
      }
      toast.success("Your workspace is ready.");
      router.replace("/overview?welcome=1");
      router.refresh();
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6" noValidate>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="size-5 text-primary" /> Business details
          </CardTitle>
          <CardDescription>How customers and your team know your business.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="businessName">Business name</Label>
            <Input id="businessName" aria-invalid={!!errors.businessName} {...register("businessName")} />
            <FieldError message={errors.businessName?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Business email</Label>
            <Input id="email" type="email" aria-invalid={!!errors.email} {...register("email")} />
            <FieldError message={errors.email?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">Business phone</Label>
            <div className="flex gap-2">
              {callingCode && (
                <span className="inline-flex h-9 items-center rounded-md border bg-muted px-3 text-sm text-muted-foreground">
                  {callingCode}
                </span>
              )}
              <Input id="phone" type="tel" autoComplete="tel" aria-invalid={!!errors.phone} {...register("phone")} />
            </div>
            <FieldError message={errors.phone?.message} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="address">Business address</Label>
            <Input id="address" {...register("address")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="website">
              Website <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Input id="website" placeholder="https://" aria-invalid={!!errors.website} {...register("website")} />
            <FieldError message={errors.website?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="size">Business size</Label>
            <NativeSelect id="size" {...register("size")}>
              {BUSINESS_SIZES.map((s) => (
                <option key={s} value={s}>
                  {BUSINESS_SIZE_LABELS[s]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="description">
              Short description <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Textarea id="description" rows={3} {...register("description")} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe2 className="size-5 text-primary" /> Location &amp; preferences
          </CardTitle>
          <CardDescription>
            Used for phone number validation, scheduling messages at the right local time, and reporting.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="country">Country</Label>
            <NativeSelect
              id="country"
              aria-invalid={!!errors.country}
              value={country}
              onChange={(e) => onCountryChange(e.target.value)}
            >
              <option value="">Select a country…</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.callingCode})
                </option>
              ))}
            </NativeSelect>
            <FieldError message={errors.country?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="currency">Currency</Label>
            <NativeSelect id="currency" aria-invalid={!!errors.currency} {...register("currency")}>
              <option value="">Select a currency…</option>
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </NativeSelect>
            <FieldError message={errors.currency?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="timezone">Timezone</Label>
            <NativeSelect id="timezone" aria-invalid={!!errors.timezone} {...register("timezone")}>
              {timezones.map((tz) => (
                <option key={tz} value={tz}>
                  {tz.replaceAll("_", " ")}
                </option>
              ))}
            </NativeSelect>
            <FieldError message={errors.timezone?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="defaultChannel">Default communication channel</Label>
            <NativeSelect id="defaultChannel" {...register("defaultChannel")}>
              <option value="sms">SMS</option>
              <option value="email" disabled>
                Email (coming later)
              </option>
              <option value="whatsapp" disabled>
                WhatsApp (coming later)
              </option>
            </NativeSelect>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="size-5 text-primary" /> Industry
          </CardTitle>
          <CardDescription>We&apos;ll suggest customer fields, tags and retention timings for your industry.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="industry">Industry</Label>
              <NativeSelect id="industry" {...register("industry")}>
                {INDUSTRIES.map((i) => (
                  <option key={i.code} value={i.code}>
                    {i.label}
                  </option>
                ))}
                <option value="custom">Something else (describe)</option>
              </NativeSelect>
            </div>
            {industry === "custom" && (
              <div className="space-y-2">
                <Label htmlFor="customIndustry">Describe your industry</Label>
                <Input id="customIndustry" aria-invalid={!!errors.customIndustry} {...register("customIndustry")} />
                <FieldError message={errors.customIndustry?.message} />
              </div>
            )}
          </div>
          {template && (
            <div className="rounded-lg border bg-accent/50 p-4 text-sm">
              <p className="font-medium text-accent-foreground">What we&apos;ll set up for {template.label.toLowerCase()}</p>
              <ul className="mt-2 grid gap-1 text-muted-foreground sm:grid-cols-2">
                <li>
                  • Customers become <strong>at risk</strong> after {template.atRiskAfterDays} days without a purchase
                </li>
                <li>
                  • and <strong>inactive</strong> after {template.inactiveAfterDays} days
                </li>
                {template.fields.length > 0 && <li>• Custom fields: {template.fields.map((f) => f.label).join(", ")}</li>}
                {template.tags.length > 0 && <li>• Starter tags: {template.tags.join(", ")}</li>}
                {template.sensitive && <li>• Stricter privacy defaults for sensitive data</li>}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Your 14-day trial starts today. No payment details needed.</p>
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" />}
          Create workspace
        </Button>
      </div>
    </form>
  );
}
