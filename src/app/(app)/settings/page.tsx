import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guard";
import { db, STORAGE_BUCKET } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { SettingsClient } from "@/components/settings/settings-client";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const admin = await requireAdmin();
  const count = async (table: string) => (await db().from(table).select("id", { count: "exact", head: true }).eq("admin_id", admin.id)).count ?? 0;
  const [avatar, tasks, notes, projects, records, transactions, files] = await Promise.all([
    admin.avatar_path ? db().storage.from(STORAGE_BUCKET).createSignedUrl(admin.avatar_path, 3600).then((r) => r.data?.signedUrl ?? null) : Promise.resolve(null),
    count("tasks"), count("notes"), count("projects"), count("custom_records"), count("transactions"), count("files"),
  ]);
  return (
    <>
      <PageHeader title="Settings" description="Manage your profile, security and application preferences." />
      <SettingsClient
        username={admin.username} displayName={admin.display_name ?? admin.username} avatarUrl={avatar} preferences={admin.preferences}
        stats={[["Tasks", tasks], ["Notes", notes], ["Projects", projects], ["Records", records], ["Transactions", transactions], ["Files", files]]}
      />
    </>
  );
}
