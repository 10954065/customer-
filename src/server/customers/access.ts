import "server-only";
import { eq } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { customers } from "@/db/schema";
import { can } from "@/lib/permissions";
import { ForbiddenError, type TenantContext } from "@/server/tenancy/context";
import { UserError } from "@/server/actions";

/**
 * Record-level access check. RLS already guarantees the customer belongs to
 * the tenant; this additionally restricts staff without customers.read_all
 * to the customers assigned to them.
 */
export async function assertCustomerVisible(tx: Tx, ctx: TenantContext, customerId: string): Promise<void> {
  const [row] = await tx
    .select({ assignedToUserId: customers.assignedToUserId })
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1);
  if (!row) throw new UserError("Customer not found.");
  if (!can(ctx.permissions, "customers.read_all") && row.assignedToUserId !== ctx.user.id) {
    throw new ForbiddenError("This customer is not assigned to you.");
  }
}
