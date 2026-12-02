import { z } from "zod";

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const CONSENT_VALUES = ["granted", "withdrawn", "unknown"] as const;

export const customerInputSchema = z
  .object({
    firstName: optionalTrimmed(80),
    lastName: optionalTrimmed(80),
    /** Optional explicit display name; derived from first/last when blank. */
    fullName: optionalTrimmed(160),
    phone: optionalTrimmed(40),
    email: z
      .string()
      .trim()
      .max(200)
      .optional()
      .nullable()
      .transform((v) => (v ? v.toLowerCase() : null))
      .refine((v) => v === null || z.string().email().safeParse(v).success, "Enter a valid email"),
    country: z
      .string()
      .trim()
      .length(2)
      .toUpperCase()
      .optional()
      .nullable()
      .or(z.literal("").transform(() => null)),
    birthMonth: z.coerce.number().int().min(1).max(12).optional().nullable().catch(null),
    birthDay: z.coerce.number().int().min(1).max(31).optional().nullable().catch(null),
    birthYear: z.coerce.number().int().min(1900).max(2100).optional().nullable().catch(null),
    category: optionalTrimmed(80),
    source: optionalTrimmed(80),
    assignedToUserId: optionalTrimmed(64),
    tags: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
    customFields: z.record(z.string(), z.unknown()).default({}),
    smsMarketingConsent: z.enum(CONSENT_VALUES).default("unknown"),
    /** Initial note (create only). */
    note: optionalTrimmed(5000),
    /** Create even if a possible duplicate exists. */
    allowDuplicate: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    const name = v.fullName || [v.firstName, v.lastName].filter(Boolean).join(" ");
    if (!name) ctx.addIssue({ code: "custom", path: ["firstName"], message: "Enter a name" });
    if (!v.phone && !v.email) ctx.addIssue({ code: "custom", path: ["phone"], message: "Add a phone number or email" });
    if ((v.birthMonth && !v.birthDay) || (!v.birthMonth && v.birthDay)) {
      ctx.addIssue({ code: "custom", path: ["birthDay"], message: "Enter both birthday month and day" });
    }
    if (v.birthMonth && v.birthDay) {
      const maxDay = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][v.birthMonth - 1];
      if (v.birthDay > maxDay) ctx.addIssue({ code: "custom", path: ["birthDay"], message: "That day doesn't exist in this month" });
    }
  });

export type CustomerInput = z.input<typeof customerInputSchema>;
export type CustomerData = z.output<typeof customerInputSchema>;

export function displayName(v: { fullName?: string | null; firstName?: string | null; lastName?: string | null }): string {
  return (v.fullName || [v.firstName, v.lastName].filter(Boolean).join(" ")).trim();
}

export const INTERACTION_TYPES = ["call", "visit", "whatsapp", "email", "meeting", "other"] as const;

export const interactionSchema = z.object({
  customerId: z.string().uuid(),
  interactionType: z.enum(INTERACTION_TYPES),
  summary: z.string().trim().min(2).max(2000),
  occurredAt: z.coerce.date().optional(),
});

export const noteSchema = z.object({
  customerId: z.string().uuid(),
  body: z.string().trim().min(1, "Write a note").max(5000),
});
