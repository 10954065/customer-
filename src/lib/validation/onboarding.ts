import { z } from "zod";
import { INDUSTRY_CODES } from "@/lib/industries";
import { isValidTimezone } from "@/lib/reference-data";

export const BUSINESS_SIZES = ["solo", "small", "medium", "large", "enterprise"] as const;
export const BUSINESS_SIZE_LABELS: Record<(typeof BUSINESS_SIZES)[number], string> = {
  solo: "Just me",
  small: "2–10 people",
  medium: "11–50 people",
  large: "51–250 people",
  enterprise: "250+ people",
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const onboardingSchema = z
  .object({
    businessName: z.string().trim().min(2, "Enter your business name").max(120),
    email: z.string().trim().email("Enter a valid email").max(200),
    phone: z.string().trim().min(5, "Enter a phone number").max(30),
    country: z.string().trim().length(2, "Select a country").toUpperCase(),
    address: optionalText(300),
    website: z
      .string()
      .trim()
      .max(200)
      .optional()
      .refine((v) => !v || /^https?:\/\/[^\s]+\.[^\s]+$/i.test(v), "Website must start with http:// or https://")
      .transform((v) => (v ? v : undefined)),
    industry: z
      .string()
      .refine((v) => v === "custom" || INDUSTRY_CODES.includes(v), "Select an industry"),
    customIndustry: optionalText(80),
    size: z.enum(BUSINESS_SIZES),
    timezone: z.string().refine(isValidTimezone, "Select a valid timezone"),
    currency: z.string().trim().length(3, "Select a currency").toUpperCase(),
    defaultChannel: z.enum(["sms", "email", "whatsapp"]).default("sms"),
    description: optionalText(1000),
  })
  .refine((v) => v.industry !== "custom" || !!v.customIndustry, {
    message: "Describe your industry",
    path: ["customIndustry"],
  });

export type OnboardingInput = z.input<typeof onboardingSchema>;
export type OnboardingData = z.output<typeof onboardingSchema>;
