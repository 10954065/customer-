"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { runAction, UserError, type ActionResult } from "@/server/actions";
import { ACTIVE_TENANT_COOKIE, AuthError, getSessionUser, listMemberships } from "@/server/tenancy/context";

/** Switch the active workspace. Membership is re-verified server-side; the cookie is only a preference. */
export async function switchWorkspaceAction(tenantId: string): Promise<ActionResult> {
  return runAction("workspace.switch", async () => {
    const user = await getSessionUser();
    if (!user) throw new AuthError();
    const id = z.string().uuid().parse(tenantId);
    const memberships = await listMemberships(user.id);
    if (!memberships.some((m) => m.tenantId === id)) throw new UserError("You are not a member of that workspace.");
    (await cookies()).set(ACTIVE_TENANT_COOKIE, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return undefined;
  });
}
