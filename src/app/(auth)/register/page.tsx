import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/tenancy/context";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Create your account" };

export default async function RegisterPage() {
  if (await getSessionUser()) redirect("/onboarding");
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
        <p className="text-sm text-muted-foreground">
          Start with a free trial. You&apos;ll set up your business workspace next.
        </p>
      </div>
      <Suspense>
        <AuthForm mode="register" />
      </Suspense>
    </div>
  );
}
