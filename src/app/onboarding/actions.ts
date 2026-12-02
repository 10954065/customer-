"use server";

import { cookies } from "next/headers";
import { onboardingSchema, type OnboardingInput } from "@/lib/validation/onboarding";
import { runAction, type ActionResult } from "@/server/actions";
import { ACTIVE_TENANT_COOKIE, AuthError, getSessionUser } from "@/server/tenancy/context";
import { createWorkspace } from "@/server/tenancy/onboarding";

export async function createWorkspaceAction(input: OnboardingInput): Promise<ActionResult<{ tenantId: string }>> {
  return runAction("onboarding.createWorkspace", async () => {
    const user = await getSessionUser();
    if (!user) throw new AuthError();
    const data = onboardingSchema.parse(input);
    const result = await createWorkspace(user.id, data);
    (await cookies()).set(ACTIVE_TENANT_COOKIE, result.tenantId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return result;
  });
}
