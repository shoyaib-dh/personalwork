"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useTheme } from "next-themes";
import {
  BarChart3, Bell, Briefcase, Calendar, CalendarClock, CheckSquare, ChevronsLeft, ChevronsRight, Database,
  FolderKanban, FolderOpen, History, LayoutDashboard, LogOut, Menu, Moon, Settings, StickyNote, Sun, Wallet, X,
} from "lucide-react";
import { logoutAction } from "@/lib/actions/auth";
import { clearNotificationsAction, markNotificationsReadAction } from "@/lib/actions/notifications";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tasks", label: "My Tasks", icon: CheckSquare },
  { href: "/planner", label: "Daily Planner", icon: CalendarClock },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/notes", label: "My Notes", icon: StickyNote },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/data", label: "Data Manager", icon: Database },
  { href: "/finance", label: "Finance", icon: Wallet },
  { href: "/files", label: "File Manager", icon: FolderOpen },
  { href: "/reports", label: "Reports & Analytics", icon: BarChart3 },
  { href: "/activity", label: "Activity History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

type Notif = { id: string; title: string; message: string | null; type: string; link: string | null; is_read: boolean; created_at: string };

export function AppShell({
  children, username, displayName, avatarUrl, notifications, unread,
}: {
  children: React.ReactNode; username: string; displayName: string; avatarUrl: string | null; notifications: Notif[]; unread: number;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try { setCollapsed(localStorage.getItem("poms.sidebar") === "collapsed"); } catch {}
  }, []);
  useEffect(() => setMobileOpen(false), [pathname]);

  function toggleCollapsed() {
    setCollapsed((c) => {
      try { localStorage.setItem("poms.sidebar", c ? "expanded" : "collapsed"); } catch {}
      return !c;
    });
  }

  const initials = (displayName || username).slice(0, 2).toUpperCase();

  const navList = (compact: boolean) => (
    <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href} href={href} title={compact ? label : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-white",
              active && "bg-sidebar-accent text-white shadow-[inset_2px_0_0_var(--blue)]",
              compact && "justify-center px-0",
            )}
          >
            <Icon className={cn("size-[18px] shrink-0", active ? "text-blue" : "text-sidebar-foreground/60 group-hover:text-white")} />
            {!compact && <span className="truncate">{label}</span>}
          </Link>
        );
      })}
    </nav>
  );

  const brand = (compact: boolean) => (
    <div className={cn("flex h-16 items-center gap-3 border-b border-sidebar-border px-5", compact && "justify-center px-0")}>
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue text-white"><Briefcase className="size-5" /></div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold text-white">POMS</p>
          <p className="truncate text-[11px] text-sidebar-foreground/60">Office Management</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className={cn("fixed inset-y-0 left-0 z-30 hidden flex-col bg-sidebar transition-[width] duration-200 md:flex", collapsed ? "w-[68px]" : "w-64")}>
        {brand(collapsed)}
        {navList(collapsed)}
        <div className="border-t border-sidebar-border p-3">
          <button onClick={toggleCollapsed} className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-white">
            {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Collapse</>}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex h-full w-72 max-w-[85%] flex-col bg-sidebar animate-in slide-in-from-left duration-200">
            {brand(false)}
            <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-3 rounded-md p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent"><X className="size-5" /></button>
            {navList(false)}
          </aside>
        </div>
      )}

      <div className={cn("transition-[padding] duration-200", collapsed ? "md:pl-[68px]" : "md:pl-64")}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur md:px-8">
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu /></Button>
          <div className="flex-1" />
          <ThemeToggle />
          <NotificationsMenu items={notifications} unread={unread} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40" aria-label="Account menu">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarUrl} alt="" className="size-9 rounded-full border object-cover" />
                ) : (
                  <span className="flex size-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{initials}</span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Signed in as <span className="font-semibold text-foreground">{username}</span></DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild><Link href="/settings"><Settings /> Settings</Link></DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void logoutAction()}><LogOut /> Log out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className="mx-auto w-full max-w-[1400px] p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <Button variant="ghost" size="icon" aria-label="Toggle theme" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      {mounted && resolvedTheme === "dark" ? <Sun /> : <Moon />}
    </Button>
  );
}

function NotificationsMenu({ items, unread }: { items: Notif[]; unread: number }) {
  const [pending, start] = useTransition();
  return (
    <DropdownMenu onOpenChange={(open) => { if (open && unread > 0) start(() => void markNotificationsReadAction()); }}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell />
          {unread > 0 && (
            <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">{unread > 9 ? "9+" : unread}</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between px-2.5 py-1.5">
          <span className="text-sm font-semibold">Notifications</span>
          {items.length > 0 && (
            <button className="text-xs text-muted-foreground hover:text-foreground" disabled={pending} onClick={() => start(() => void clearNotificationsAction())}>Clear all</button>
          )}
        </div>
        <DropdownMenuSeparator />
        {items.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            {items.map((n) => (
              <DropdownMenuItem key={n.id} asChild>
                <Link href={n.link ?? "#"} className="flex-col items-start gap-0.5 py-2">
                  <span className={cn("text-sm", !n.is_read && "font-semibold")}>{n.title}</span>
                  {n.message && <span className="text-xs text-muted-foreground">{n.message}</span>}
                  <span className="text-[11px] text-muted-foreground/70">{formatDateTime(n.created_at)}</span>
                </Link>
              </DropdownMenuItem>
            ))}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
