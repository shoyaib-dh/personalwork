import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { readSession } from "./session";

export type Admin = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_path: string | null;
  token_version: number;
  preferences: AdminPreferences;
};

export type AdminPreferences = {
  theme: "light" | "dark" | "system";
  currency: string;
  date_format: string;
  notifications: { reminders: boolean; deadlines: boolean };
};

export const DEFAULT_PREFERENCES: AdminPreferences = {
  theme: "system",
  currency: "BDT",
  date_format: "dd MMM yyyy",
  notifications: { reminders: true, deadlines: true },
};

/** Returns the verified admin or null. Verifies the signed cookie AND the DB token version. */
export const getAdmin = cache(async (): Promise<Admin | null> => {
  const session = await readSession();
  if (!session) return null;
  const { data } = await db()
    .from("admin_users")
    .select("id, username, display_name, avatar_path, token_version, preferences")
    .eq("id", session.sub)
    .maybeSingle();
  if (!data || data.token_version !== session.tv) return null;
  return { ...data, preferences: { ...DEFAULT_PREFERENCES, ...(data.preferences ?? {}) } } as Admin;
});

/** Use at the top of every protected page, layout, and server action. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) redirect("/login");
  return admin;
}
