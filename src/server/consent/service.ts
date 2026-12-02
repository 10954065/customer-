import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { consentRecords, customerEvents, customers, suppressionRecords } from "@/db/schema";

export type ConsentStatus = "granted" | "withdrawn" | "unknown";
export type MessagePurpose = "promotional" | "service";

/**
 * Record a consent change in the append-only ledger and update the cached
 * status on the customer. Withdrawal of SMS marketing consent also adds the
 * number to the marketing suppression list.
 */
export async function recordConsent(
  tx: Tx,
  args: {
    tenantId: string;
    customerId: string;
    channel: "sms" | "email";
    purpose: "marketing" | "service";
    status: ConsentStatus;
    source: string;
    actorUserId?: string | null;
    note?: string;
  },
): Promise<void> {
  await tx.insert(consentRecords).values({
    tenantId: args.tenantId,
    customerId: args.customerId,
    channel: args.channel,
    purpose: args.purpose,
    status: args.status,
    source: args.source,
    note: args.note,
    recordedByUserId: args.actorUserId ?? null,
  });

  if (args.purpose !== "marketing") return;

  const column = args.channel === "sms" ? { smsMarketingConsent: args.status } : { emailMarketingConsent: args.status };
  const [cust] = await tx.update(customers).set(column).where(eq(customers.id, args.customerId)).returning({
    phone: customers.phone,
    email: customers.email,
  });
  const address = args.channel === "sms" ? cust?.phone : cust?.email;
  if (address) {
    if (args.status === "withdrawn") {
      await tx
        .insert(suppressionRecords)
        .values({ tenantId: args.tenantId, channel: args.channel, address, scope: "marketing", reason: args.source })
        .onConflictDoNothing();
    } else if (args.status === "granted") {
      await tx
        .delete(suppressionRecords)
        .where(
          and(
            eq(suppressionRecords.channel, args.channel),
            eq(suppressionRecords.address, address),
            eq(suppressionRecords.scope, "marketing"),
          ),
        );
    }
  }

  const verb = args.status === "granted" ? "granted" : args.status === "withdrawn" ? "withdrawn" : "set to unknown";
  await tx.insert(customerEvents).values({
    tenantId: args.tenantId,
    customerId: args.customerId,
    kind: "consent",
    summary: `${args.channel.toUpperCase()} marketing consent ${verb} (${args.source})`,
    actorUserId: args.actorUserId ?? null,
  });
}

export type EligibilityReason = "ok" | "no_address" | "no_consent" | "suppressed";

/**
 * Decide whether a customer may receive a message.
 * - Promotional messages require GRANTED marketing consent and no suppression.
 * - Service messages are allowed unless the address is fully suppressed ("all").
 */
export function checkEligibility(args: {
  purpose: MessagePurpose;
  address: string | null;
  marketingConsent: string;
  suppressionScopes: string[];
}): EligibilityReason {
  if (!args.address) return "no_address";
  if (args.suppressionScopes.includes("all")) return "suppressed";
  if (args.purpose === "promotional") {
    if (args.suppressionScopes.includes("marketing")) return "suppressed";
    if (args.marketingConsent !== "granted") return "no_consent";
  }
  return "ok";
}

/** Map of address -> suppression scopes for a set of addresses on a channel. */
export async function loadSuppressions(tx: Tx, channel: string, addresses: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (addresses.length === 0) return map;
  const rows = await tx
    .select({ address: suppressionRecords.address, scope: suppressionRecords.scope })
    .from(suppressionRecords)
    .where(and(eq(suppressionRecords.channel, channel), inArray(suppressionRecords.address, addresses)));
  for (const r of rows) map.set(r.address, [...(map.get(r.address) ?? []), r.scope]);
  return map;
}
