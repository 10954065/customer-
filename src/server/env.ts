import "server-only";
import { z } from "zod";

/**
 * Server-only environment. NEVER import this from a Client Component.
 * Secrets here must never be prefixed NEXT_PUBLIC_.
 */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required (runtime role, RLS-enforced)"),
  DATABASE_ADMIN_URL: z.string().min(1, "DATABASE_ADMIN_URL is required (owner role)"),

  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),

  /** base64-encoded 32-byte key used for AES-256-GCM credential encryption. */
  ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, "base64").length === 32, "ENCRYPTION_KEY must be 32 bytes, base64"),

  AI_GATEWAY_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().optional(),
  GROQ_BASE_URL: z.string().url().default("https://api.groq.com/openai/v1"),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),

  /** When "true", SMS adapters are replaced by a recording fake. Required in automated tests. */
  SMS_SANDBOX: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | null = null;

export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid server environment: ${issues}`);
  }
  cached = parsed.data;
  return cached;
}
