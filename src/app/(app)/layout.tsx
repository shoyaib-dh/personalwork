import { requireAdmin } from "@/lib/auth/guard";
import { syncAndLoadNotifications } from "@/lib/notifications";
import { db, STORAGE_BUCKET } from "@/lib/supabase";
import { AppShell } from "@/components/layout/app-shell";
import { PrefsProvider } from "@/components/prefs-provider";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const [{ items, unread }, avatar] = await Promise.all([
    syncAndLoadNotifications(admin),
    admin.avatar_path
      ? db().storage.from(STORAGE_BUCKET).createSignedUrl(admin.avatar_path, 3600).then((r) => r.data?.signedUrl ?? null)
      : Promise.resolve(null),
  ]);

  return (
    <PrefsProvider dateFormat={admin.preferences.date_format} theme={admin.preferences.theme}>
    <AppShell
      username={admin.username}
      displayName={admin.display_name ?? admin.username}
      avatarUrl={avatar}
      notifications={items}
      unread={unread}
    >
      {children}
    </AppShell>
    </PrefsProvider>
  );
}
