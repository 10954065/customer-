import { describe, expect, it } from "vitest";
import { assignableRoles, can, resolvePermissions } from "@/lib/permissions";

describe("role permissions", () => {
  it("gives owners every permission including billing", () => {
    const p = resolvePermissions("owner");
    expect(can(p, "billing.manage")).toBe(true);
    expect(can(p, "integrations.manage")).toBe(true);
  });

  it("denies admins billing management", () => {
    expect(can(resolvePermissions("admin"), "billing.manage")).toBe(false);
    expect(can(resolvePermissions("admin"), "team.manage")).toBe(true);
  });

  it("denies staff owner-level actions", () => {
    const p = resolvePermissions("staff");
    for (const perm of ["billing.manage", "team.manage", "integrations.manage", "campaigns.approve", "customers.export"] as const) {
      expect(can(p, perm)).toBe(false);
    }
    expect(can(p, "tasks.write")).toBe(true);
    expect(can(p, "customers.read_all")).toBe(false);
  });

  it("never lets an override grant owner-only permissions to non-owners", () => {
    const p = resolvePermissions("admin", { grant: ["billing.manage"], revoke: [] });
    expect(can(p, "billing.manage")).toBe(false);
  });

  it("applies grants and revokes for non-owners", () => {
    const p = resolvePermissions("staff", { grant: ["customers.export"], revoke: ["tasks.write"] });
    expect(can(p, "customers.export")).toBe(true);
    expect(can(p, "tasks.write")).toBe(false);
  });

  it("ignores revokes on owners and unknown permission strings", () => {
    const p = resolvePermissions("owner", { grant: ["not.a.permission"], revoke: ["team.manage"] });
    expect(can(p, "team.manage")).toBe(true);
  });

  it("restricts which roles each role may assign", () => {
    expect(assignableRoles("owner")).toContain("admin");
    expect(assignableRoles("admin")).not.toContain("admin");
    expect(assignableRoles("admin")).not.toContain("owner");
    expect(assignableRoles("staff")).toEqual([]);
  });
});
