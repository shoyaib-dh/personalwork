"use client";

import { useRef, useState } from "react";
import { useTheme } from "next-themes";
import { Camera, Database, Download, KeyRound, Loader2, LogOut, Monitor, Moon, Palette, Sun, Trash2, User } from "lucide-react";
import { toast } from "sonner";
import { changePasswordAction, logoutAction } from "@/lib/actions/auth";
import { CURRENCIES, DATE_FORMATS, removeAvatarAction, updatePreferencesAction, updateProfileAction, uploadAvatarAction } from "@/lib/actions/settings";
import type { AdminPreferences } from "@/lib/auth/guard";
import { useRun } from "@/lib/use-run";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { currencySymbol } from "@/lib/format";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

export function SettingsClient({ username, displayName, avatarUrl, preferences, stats }: {
  username: string; displayName: string; avatarUrl: string | null; preferences: AdminPreferences; stats: [string, number][];
}) {
  return (
    <Tabs defaultValue="profile">
      <TabsList className="h-auto flex-wrap">
        <TabsTrigger value="profile"><User className="size-4" /> Profile</TabsTrigger>
        <TabsTrigger value="security"><KeyRound className="size-4" /> Security</TabsTrigger>
        <TabsTrigger value="preferences"><Palette className="size-4" /> Preferences</TabsTrigger>
        <TabsTrigger value="data"><Database className="size-4" /> Data &amp; backup</TabsTrigger>
      </TabsList>
      <TabsContent value="profile"><ProfileTab username={username} displayName={displayName} avatarUrl={avatarUrl} /></TabsContent>
      <TabsContent value="security"><SecurityTab /></TabsContent>
      <TabsContent value="preferences"><PreferencesTab initial={preferences} /></TabsContent>
      <TabsContent value="data"><DataTab stats={stats} /></TabsContent>
    </Tabs>
  );
}

function ProfileTab({ username, displayName, avatarUrl }: { username: string; displayName: string; avatarUrl: string | null }) {
  const { run, pending } = useRun();
  const [name, setName] = useState(displayName);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function pick(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.set("avatar", file);
    setBusy(true);
    run(() => uploadAvatarAction(fd), { onDone: () => setBusy(false) });
    if (input.current) input.current.value = "";
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader><CardTitle>Admin profile</CardTitle><CardDescription>Your name and photo appear in the app header.</CardDescription></CardHeader>
      <CardContent className="grid gap-6">
        <div className="flex items-center gap-4">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarUrl} alt="Profile photo" className="size-20 rounded-full border object-cover" />
          ) : (
            <div className="flex size-20 items-center justify-center rounded-full bg-primary text-2xl font-semibold text-primary-foreground">{displayName.slice(0, 2).toUpperCase()}</div>
          )}
          <div className="flex flex-wrap gap-2">
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => void pick(e.target.files)} />
            <Button variant="outline" size="sm" disabled={busy || pending} onClick={() => input.current?.click()}>{busy ? <Loader2 className="animate-spin" /> : <Camera />} Change photo</Button>
            {avatarUrl && <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => removeAvatarAction())}><Trash2 /> Remove</Button>}
          </div>
        </div>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run(() => updateProfileAction({ display_name: name })); }}>
          <Field label="Username" htmlFor="s-user" hint="The username is set during initial setup."><Input id="s-user" value={username} disabled /></Field>
          <Field label="Display name" htmlFor="s-name"><Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} /></Field>
          <div><Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Save profile</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}

function SecurityTab() {
  const { run, pending } = useRun();
  const [f, setF] = useState({ current: "", next: "", confirm: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  return (
    <div className="grid max-w-2xl gap-4">
      <Card>
        <CardHeader><CardTitle>Change password</CardTitle><CardDescription>At least 10 characters with upper-case, lower-case and a number. Changing it signs out all other sessions.</CardDescription></CardHeader>
        <CardContent>
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run(() => changePasswordAction(f), { onDone: () => setF({ current: "", next: "", confirm: "" }), refresh: false }); }}>
            <Field label="Current password" htmlFor="pw-cur"><Input id="pw-cur" type="password" autoComplete="current-password" value={f.current} onChange={set("current")} required /></Field>
            <Field label="New password" htmlFor="pw-new"><Input id="pw-new" type="password" autoComplete="new-password" value={f.next} onChange={set("next")} required minLength={10} /></Field>
            <Field label="Confirm new password" htmlFor="pw-conf"><Input id="pw-conf" type="password" autoComplete="new-password" value={f.confirm} onChange={set("confirm")} required /></Field>
            <div><Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Update password</Button></div>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Session</CardTitle><CardDescription>Sessions expire automatically and use secure HTTP-only cookies.</CardDescription></CardHeader>
        <CardContent><form action={logoutAction}><Button type="submit" variant="outline"><LogOut /> Log out</Button></form></CardContent>
      </Card>
    </div>
  );
}

function PreferencesTab({ initial }: { initial: AdminPreferences }) {
  const { run, pending } = useRun();
  const { setTheme } = useTheme();
  const [p, setP] = useState(initial);
  const themes = [{ v: "light", l: "Light", i: Sun }, { v: "dark", l: "Dark", i: Moon }, { v: "system", l: "System", i: Monitor }] as const;
  return (
    <Card className="max-w-2xl">
      <CardHeader><CardTitle>Application preferences</CardTitle><CardDescription>Appearance, formats and notifications.</CardDescription></CardHeader>
      <CardContent className="grid gap-6">
        <div className="grid gap-2">
          <span className="text-sm font-medium">Theme</span>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
            {themes.map(({ v, l, i: Icon }) => (
              <button type="button" key={v} role="radio" aria-checked={p.theme === v} onClick={() => { setP((s) => ({ ...s, theme: v })); setTheme(v); }}
                className={cn("flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition", p.theme === v ? "border-blue bg-accent text-accent-foreground" : "hover:bg-muted")}>
                <Icon className="size-4" /> {l}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Default currency" htmlFor="pf-cur">
            <Select id="pf-cur" value={p.currency} onChange={(e) => setP((s) => ({ ...s, currency: e.target.value }))}>{CURRENCIES.map((c) => <option key={c} value={c}>{c} ({currencySymbol(c)})</option>)}</Select>
          </Field>
          <Field label="Date format" htmlFor="pf-date">
            <Select id="pf-date" value={p.date_format} onChange={(e) => setP((s) => ({ ...s, date_format: e.target.value }))}>{DATE_FORMATS.map((d) => <option key={d} value={d}>{format(new Date(), d)}</option>)}</Select>
          </Field>
        </div>
        <div className="grid gap-3">
          <span className="text-sm font-medium">Notifications</span>
          {([["reminders", "Activity reminders", "Notify me before scheduled activities start"], ["deadlines", "Task deadlines", "Notify me about tasks that are due soon or overdue"]] as const).map(([k, t, d]) => (
            <div key={k} className="flex items-center justify-between gap-4 rounded-lg border p-3">
              <div><p className="text-sm font-medium">{t}</p><p className="text-xs text-muted-foreground">{d}</p></div>
              <Switch checked={p.notifications[k]} onCheckedChange={(v) => setP((s) => ({ ...s, notifications: { ...s.notifications, [k]: v } }))} aria-label={t} />
            </div>
          ))}
        </div>
        <div><Button disabled={pending} onClick={() => run(() => updatePreferencesAction(p))}>{pending && <Loader2 className="animate-spin" />} Save preferences</Button></div>
      </CardContent>
    </Card>
  );
}

function DataTab({ stats }: { stats: [string, number][] }) {
  return (
    <div className="grid max-w-2xl gap-4">
      <Card>
        <CardHeader><CardTitle>Your data</CardTitle><CardDescription>A summary of what is stored in your workspace.</CardDescription></CardHeader>
        <CardContent><dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {stats.map(([k, v]) => <div key={k} className="rounded-lg border p-3"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="text-xl font-semibold">{v}</dd></div>)}
        </dl></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Database backup &amp; export</CardTitle><CardDescription>Download all your data as a JSON file. Uploaded files are stored separately in secure storage and are not included.</CardDescription></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild><a href="/api/export/backup" onClick={() => toast.info("Preparing your backup…")}><Download /> Download full backup (JSON)</a></Button>
          <Button asChild variant="outline"><a href="/api/export/finance?format=xlsx"><Download /> Finance (Excel)</a></Button>
        </CardContent>
      </Card>
    </div>
  );
}
