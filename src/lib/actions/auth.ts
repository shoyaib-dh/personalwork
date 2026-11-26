"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/supabase";
import { createSession, destroySession } from "@/lib/auth/session";
import { requireAdmin } from "@/lib/auth/guard";
import { fail, guarded, logActivity, ok, zodMessage, type ActionResult } from "@/lib/action";

const MAX_FAILED_PER_ACCOUNT = 5;
const MAX_FAILED_PER_IP = 20;
const WINDOW_MINUTES = 15;

// Used to keep response time constant for unknown usernames.
let dummyHash: string | null = null;
function getDummyHash() {
  return (dummyHash ??= bcrypt.hashSync("poms-dummy-password", 12));
}

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required").max(64),
  password: z.string().min(1, "Password is required").max(200),
});

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}

export async function loginAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = loginSchema.safeParse({ username: formData.get("username"), password: formData.get("password") });
  if (!parsed.success) return fail(zodMessage(parsed.error));
  const next = String(formData.get("next") ?? "");

  const username = parsed.data.username.toLowerCase();
  const ip = await clientIp();
  const since = new Date(Date.now() - WINDOW_MINUTES * 60_000).toISOString();

  try {
    const [byAccount, byIp] = await Promise.all([
      db().from("login_attempts").select("id", { count: "exact", head: true })
        .eq("identifier", username).eq("success", false).gte("created_at", since),
      db().from("login_attempts").select("id", { count: "exact", head: true })
        .eq("ip", ip).eq("success", false).gte("created_at", since),
    ]);
    if ((byAccount.count ?? 0) >= MAX_FAILED_PER_ACCOUNT || (byIp.count ?? 0) >= MAX_FAILED_PER_IP) {
      return fail(`Too many failed attempts. Please try again in ${WINDOW_MINUTES} minutes.`);
    }

    const { data: admin } = await db()
      .from("admin_users").select("id, password_hash, token_version")
      .ilike("username", username).maybeSingle();

    const valid = await bcrypt.compare(parsed.data.password, admin?.password_hash ?? getDummyHash());
    await db().from("login_attempts").insert({ identifier: username, ip, success: !!(admin && valid) });

    if (!admin || !valid) return fail("Invalid username or password.");

    await db().from("admin_users").update({ last_login_at: new Date().toISOString() }).eq("id", admin.id);
    await createSession(admin.id, admin.token_version);
    await logActivity(admin.id, "login", "system", null, "Signed in");
    // Clean up old attempts opportunistically.
    void db().from("login_attempts").delete().lt("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString());
  } catch (e) {
    console.error("[login]", e);
    return fail("Unable to sign in right now. Check the database configuration and try again.");
  }

  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

const passwordSchema = z
  .object({
    current: z.string().min(1, "Current password is required"),
    next: z.string().min(10, "New password must be at least 10 characters").max(200)
      .regex(/[a-z]/, "Include a lowercase letter").regex(/[A-Z]/, "Include an uppercase letter")
      .regex(/[0-9]/, "Include a number"),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export async function changePasswordAction(input: { current: string; next: string; confirm: string }): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = passwordSchema.safeParse(input);
    if (!parsed.success) return fail(zodMessage(parsed.error));

    const { data } = await db().from("admin_users").select("password_hash").eq("id", admin.id).single();
    if (!data || !(await bcrypt.compare(parsed.data.current, data.password_hash))) return fail("Current password is incorrect.");
    if (parsed.data.current === parsed.data.next) return fail("New password must be different from the current one.");

    const hash = await bcrypt.hash(parsed.data.next, 12);
    const tokenVersion = admin.token_version + 1; // invalidates all other sessions
    const { error } = await db().from("admin_users").update({ password_hash: hash, token_version: tokenVersion }).eq("id", admin.id);
    if (error) return fail("Could not update password.");
    await createSession(admin.id, tokenVersion);
    await logActivity(admin.id, "password_changed", "system", null, "Password changed");
    return ok("Password updated. Other sessions were signed out.");
  });
}
