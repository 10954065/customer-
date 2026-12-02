import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, withTenant, type Tx } from "@/db/client";
import { businessProfiles, platformAdmins, tenantMemberships, tenants } from "@/db/schema";
import { auth } from "@/server/auth/auth";
import { can, resolvePermissions, type Permission, type Role } from "@/lib/permissions";

export const ACTIVE_TENANT_COOKIE = "cl_tenant";

export class AuthError extends Error {
  constructor(message = "You must be signed in.") {
    super(message);
    this.name = "AuthError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "You do not have permission to perform this action.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export type SessionUser = { id: string; name: string; email: string };

export type TenantContext = {
  tenantId: string;
  tenantName: string;
  tenantStatus: "active" | "suspended" | "closed";
  user: SessionUser;
  role: Role;
  permissions: ReadonlySet<Permission>;
  profile: {
    businessName: string;
    country: string;
    timezone: string;
    currency: string;
    locale: string;
    industry: string;
  } | null;
};

/** Current session (deduplicated per request). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  return { id: session.user.id, name: session.user.name, email: session.user.email };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export const isPlatformAdmin = cache(async (userId: string): Promise<boolean> => {
  const rows = await getDb()
    .select({ userId: platformAdmins.userId })
    .from(platformAdmins)
    .where(eq(platformAdmins.userId, userId))
    .limit(1);
  return rows.length > 0;
});

export type MembershipSummary = {
  tenantId: string;
  tenantName: string;
  role: Role;
  tenantStatus: "active" | "suspended" | "closed";
  onboardingCompleted: boolean;
};

/** All ACTIVE memberships for a user. Filtered by the authenticated user id only. */
export const listMemberships = cache(async (userId: string): Promise<MembershipSummary[]> => {
  const rows = await getDb()
    .select({
      tenantId: tenants.id,
      tenantName: tenants.name,
      role: tenantMemberships.role,
      tenantStatus: tenants.status,
      onboardingCompletedAt: tenants.onboardingCompletedAt,
    })
    .from(tenantMemberships)
    .innerJoin(tenants, eq(tenants.id, tenantMemberships.tenantId))
    .where(and(eq(tenantMemberships.userId, userId), eq(tenantMemberships.status, "active")))
    .orderBy(tenantMemberships.createdAt);
  return rows.map((r) => ({
    tenantId: r.tenantId,
    tenantName: r.tenantName,
    role: r.role,
    tenantStatus: r.tenantStatus,
    onboardingCompleted: r.onboardingCompletedAt !== null,
  }));
});

/**
 * Resolve the active tenant for the signed-in user. The cookie is only a
 * *preference*: it is re-verified against the user's memberships every
 * request, so a tampered cookie can never grant access to another tenant.
 */
export const resolveTenantContext = cache(async (): Promise<TenantContext | null> => {
  const user = await getSessionUser();
  if (!user) return null;
  const memberships = await listMemberships(user.id);
  if (memberships.length === 0) return null;

  const preferred = (await cookies()).get(ACTIVE_TENANT_COOKIE)?.value;
  const chosen = memberships.find((m) => m.tenantId === preferred) ?? memberships[0];

  const [membership] = await getDb()
    .select()
    .from(tenantMemberships)
    .where(
      and(
        eq(tenantMemberships.tenantId, chosen.tenantId),
        eq(tenantMemberships.userId, user.id),
        eq(tenantMemberships.status, "active"),
      ),
    )
    .limit(1);
  if (!membership) return null;

  const profile = await withTenant(chosen.tenantId, async (tx) => {
    const [p] = await tx.select().from(businessProfiles).limit(1);
    return p ?? null;
  });

  return {
    tenantId: chosen.tenantId,
    tenantName: chosen.tenantName,
    tenantStatus: chosen.tenantStatus,
    user,
    role: membership.role,
    permissions: resolvePermissions(membership.role, membership.permissionOverrides),
    profile: profile
      ? {
          businessName: profile.businessName,
          country: profile.country,
          timezone: profile.timezone,
          currency: profile.currency,
          locale: profile.locale,
          industry: profile.industry,
        }
      : null,
  };
});

/**
 * For pages/layouts: require a signed-in user with an onboarded, active
 * workspace, optionally holding `permission`. Redirects otherwise.
 */
export async function requireTenantPage(permission?: Permission): Promise<TenantContext> {
  await requireUser();
  const ctx = await resolveTenantContext();
  if (!ctx || !ctx.profile) redirect("/onboarding");
  if (ctx.tenantStatus !== "active") redirect("/suspended");
  if (permission && !can(ctx.permissions, permission)) redirect("/overview?denied=1");
  return ctx;
}

/**
 * For Server Actions and Route Handlers: same checks, but throws so the
 * caller can return a structured error instead of redirecting.
 */
export async function authorize(permission?: Permission): Promise<TenantContext> {
  const user = await getSessionUser();
  if (!user) throw new AuthError();
  const ctx = await resolveTenantContext();
  if (!ctx || !ctx.profile) throw new ForbiddenError("No active workspace.");
  if (ctx.tenantStatus !== "active") throw new ForbiddenError("This workspace is suspended.");
  if (permission && !can(ctx.permissions, permission)) throw new ForbiddenError();
  return ctx;
}

/** Run tenant-scoped database work for an authorised context. */
export function tenantTx<T>(ctx: Pick<TenantContext, "tenantId">, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withTenant(ctx.tenantId, fn);
}

/** Restrict customer visibility for users without customers.read_all (staff see assigned customers). */
export function canSeeAllCustomers(ctx: TenantContext): boolean {
  return can(ctx.permissions, "customers.read_all");
}
