import "server-only";
import { ZodError } from "zod";
import { AuthError, ForbiddenError } from "@/server/tenancy/context";
import { logger } from "@/server/logger";

/** A user-facing, expected failure (validation, limits, business rules). */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

/**
 * Wrap a server action so that expected errors become structured results and
 * unexpected errors are logged server-side with a generic message to the user
 * (internal details never reach the browser).
 */
export async function runAction<T>(name: string, fn: () => Promise<T>, successMessage?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data, message: successMessage };
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of error.issues) {
        const key = issue.path.join(".") || "_form";
        (fieldErrors[key] ??= []).push(issue.message);
      }
      return { ok: false, error: "Please correct the highlighted fields.", fieldErrors };
    }
    if (error instanceof UserError || error instanceof ForbiddenError || error instanceof AuthError) {
      return { ok: false, error: error.message };
    }
    // Next.js uses thrown errors for redirect()/notFound(); let them propagate.
    if (isNextControlFlowError(error)) throw error;
    logger.error(`action.${name}.failed`, { error });
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

function isNextControlFlowError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("digest" in error)) return false;
  const digest = String((error as { digest: unknown }).digest);
  return digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_NOT_FOUND") || digest.startsWith("NEXT_HTTP_ERROR");
}
