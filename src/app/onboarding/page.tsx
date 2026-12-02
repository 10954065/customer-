import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { listMemberships, requireUser } from "@/server/tenancy/context";
import { COUNTRIES, CURRENCIES, TIMEZONES } from "@/lib/reference-data";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your workspace" };

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const user = await requireUser();
  const params = await searchParams;
  const memberships = await listMemberships(user.id);
  // Existing members go to their workspace unless they explicitly create another.
  if (memberships.length > 0 && params.new !== "1") redirect("/overview");

  return (
    <div className="min-h-svh bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4">
          <Logo />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10">
        <div className="mb-8 space-y-2">
          <p className="text-sm font-medium text-primary">Welcome, {user.name.split(" ")[0]}</p>
          <h1 className="text-3xl font-semibold tracking-tight">Set up your business workspace</h1>
          <p className="max-w-xl text-muted-foreground">
            Tell us about your business. We use this to set your timezone, currency and phone formats, and to
            suggest customer fields and automations for your industry. You can change everything later.
          </p>
        </div>
        {/* Reference lists are computed on the server so SSR and hydration use identical ICU data. */}
        <OnboardingForm defaultEmail={user.email} countries={COUNTRIES} currencies={CURRENCIES} timezones={TIMEZONES} />
      </main>
    </div>
  );
}
