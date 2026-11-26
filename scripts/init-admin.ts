/**
 * Creates (or resets) the single admin account.
 *
 *   1. Copy .env.example to .env.local and fill in the values.
 *   2. Run: npm run init-admin
 *
 * The password is read from ADMIN_PASSWORD, hashed with bcrypt and stored in
 * the database. It is never written to disk or committed anywhere.
 */
import bcrypt from "bcryptjs";
import { createClient } from "@supabase/supabase-js";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const username = (process.env.ADMIN_USERNAME ?? "").trim();
  const password = process.env.ADMIN_PASSWORD ?? "";

  if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  if (!username) throw new Error("Missing ADMIN_USERNAME in .env.local");
  if (password.length < 10 || password === "set-your-own-strong-password-locally") {
    throw new Error("Set ADMIN_PASSWORD in .env.local to a strong password (at least 10 characters).");
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const hash = await bcrypt.hash(password, 12);

  const { data: existing, error: findError } = await supabase
    .from("admin_users").select("id, token_version").ilike("username", username).maybeSingle();
  if (findError) throw new Error(`Could not query admin_users. Did you run the migration? (${findError.message})`);

  if (existing) {
    const { error } = await supabase.from("admin_users")
      .update({ password_hash: hash, token_version: existing.token_version + 1 }).eq("id", existing.id);
    if (error) throw error;
    console.log(`Updated password for admin "${username}". Existing sessions were signed out.`);
  } else {
    const { error } = await supabase.from("admin_users")
      .insert({ username, password_hash: hash, display_name: username });
    if (error) throw error;
    console.log(`Created admin "${username}".`);
  }
}

main().catch((e) => {
  console.error(`\nError: ${e instanceof Error ? e.message : e}\n`);
  process.exit(1);
});
