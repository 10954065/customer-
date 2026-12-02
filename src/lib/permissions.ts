/**
 * Role-based access control catalogue. Pure module (safe for client and server);
 * enforcement happens server-side in src/server/tenancy/context.ts.
 */

export const PERMISSIONS = [
  "customers.read",
  "customers.read_all", // otherwise staff only see customers assigned to them
  "customers.write",
  "customers.delete",
  "customers.import",
  "customers.export",
  "customers.merge",
  "segments.read",
  "segments.write",
  "transactions.write",
  "tasks.read",
  "tasks.write",
  "tasks.assign",
  "appointments.read",
  "appointments.write",
  "occasions.manage",
  "automations.read",
  "automations.write",
  "automations.activate",
  "campaigns.read",
  "campaigns.write",
  "campaigns.approve",
  "messages.read",
  "messages.send",
  "templates.write",
  "loyalty.read",
  "loyalty.manage",
  "feedback.read",
  "feedback.manage",
  "ai.use",
  "analytics.read",
  "analytics.export",
  "integrations.read",
  "integrations.manage",
  "team.read",
  "team.manage",
  "settings.manage",
  "billing.manage",
  "audit.read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLES = ["owner", "admin", "marketing_manager", "staff"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Business Owner",
  admin: "Business Admin",
  marketing_manager: "Marketing Manager",
  staff: "Staff",
};

const ALL = new Set<Permission>(PERMISSIONS);

const ADMIN_EXCLUDED: Permission[] = ["billing.manage"];

const MARKETING: Permission[] = [
  "customers.read",
  "customers.read_all",
  "customers.write",
  "customers.export",
  "segments.read",
  "segments.write",
  "tasks.read",
  "tasks.write",
  "appointments.read",
  "occasions.manage",
  "automations.read",
  "automations.write",
  "automations.activate",
  "campaigns.read",
  "campaigns.write",
  "campaigns.approve",
  "messages.read",
  "messages.send",
  "templates.write",
  "loyalty.read",
  "feedback.read",
  "ai.use",
  "analytics.read",
  "analytics.export",
  "integrations.read",
];

const STAFF: Permission[] = [
  "customers.read",
  "customers.write",
  "transactions.write",
  "tasks.read",
  "tasks.write",
  "appointments.read",
  "appointments.write",
  "messages.read",
  "loyalty.read",
  "feedback.read",
  "feedback.manage",
  "ai.use",
];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  owner: ALL,
  admin: new Set(PERMISSIONS.filter((p) => !ADMIN_EXCLUDED.includes(p))),
  marketing_manager: new Set(MARKETING),
  staff: new Set(STAFF),
};

/** Permissions only an owner may ever hold, regardless of overrides. */
export const OWNER_ONLY: ReadonlySet<Permission> = new Set<Permission>(["billing.manage"]);

export type PermissionOverrides = { grant: string[]; revoke: string[] };

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}

/** Effective permissions = role defaults + grants - revokes, never exceeding owner-only boundaries. */
export function resolvePermissions(role: Role, overrides?: PermissionOverrides | null): Set<Permission> {
  const result = new Set<Permission>(ROLE_PERMISSIONS[role]);
  for (const p of overrides?.grant ?? []) {
    if (!isPermission(p)) continue;
    if (OWNER_ONLY.has(p) && role !== "owner") continue;
    result.add(p);
  }
  for (const p of overrides?.revoke ?? []) {
    if (!isPermission(p)) continue;
    if (role === "owner") continue; // owners cannot be locked out of their own workspace
    result.delete(p);
  }
  return result;
}

export function can(perms: ReadonlySet<Permission>, permission: Permission): boolean {
  return perms.has(permission);
}

/** Roles that `actor` may assign to others. Nobody but an owner can create owners/admins. */
export function assignableRoles(actor: Role): Role[] {
  if (actor === "owner") return ["owner", "admin", "marketing_manager", "staff"];
  if (actor === "admin") return ["marketing_manager", "staff"];
  return [];
}
