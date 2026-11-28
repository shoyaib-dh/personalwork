import "server-only";
import { z } from "zod";
import { db } from "@/lib/supabase";

export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string };

export function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

export function ok<T = undefined>(message?: string, data?: T): ActionResult<T> {
  return { ok: true, message, data };
}

export function zodMessage(err: z.ZodError): string {
  const first = err.issues[0];
  const path = first.path.length ? `${first.path.join(".")}: ` : "";
  return `${path}${first.message}`;
}

/** Wrap an action body so unexpected errors become friendly failures. */
export async function guarded<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (e) {
    // Next.js redirect/notFound errors must propagate.
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
    console.error("[action error]", e);
    const msg = e instanceof Error ? e.message : "Something went wrong";
    return fail(msg.length > 200 ? "Something went wrong. Please try again." : msg);
  }
}

export async function logActivity(
  adminId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  description: string,
  metadata: Record<string, unknown> = {},
) {
  const { error } = await db().from("activity_logs").insert({
    admin_id: adminId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    description,
    metadata,
  });
  if (error) console.error("[activity log]", error.message);
}

export const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
export const optionalText = z.preprocess(emptyToNull, z.string().trim().max(5000).nullable().optional());
const realDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const optionalDate = z.preprocess(emptyToNull, z.string().refine((s) => { try { return realDate(s); } catch { return false; } }, "Invalid date").nullable().optional());
export const optionalUuid = z.preprocess(emptyToNull, z.string().uuid().nullable().optional());
