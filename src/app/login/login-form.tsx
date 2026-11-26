"use client";

import { useActionState } from "react";
import { Briefcase, Loader2, Lock, User } from "lucide-react";
import { loginAction } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(loginAction, null);

  return (
    <div className="rounded-2xl border bg-card p-8 shadow-xl shadow-primary/5">
      <div className="mb-7 flex flex-col items-center text-center">
        <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md">
          <Briefcase className="size-6" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight">Welcome back</h1>
        <p className="mt-1 text-sm text-muted-foreground">Sign in to your office workspace</p>
      </div>

      <form action={action} className="grid gap-4">
        <input type="hidden" name="next" value={next ?? ""} />
        <div className="grid gap-1.5">
          <Label htmlFor="username">Username</Label>
          <div className="relative">
            <User className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input id="username" name="username" autoComplete="username" required autoFocus className="pl-9" placeholder="Enter your username" />
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input id="password" name="password" type="password" autoComplete="current-password" required className="pl-9" placeholder="Enter your password" />
          </div>
        </div>
        {state && !state.ok ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>
        ) : null}
        <Button type="submit" size="lg" disabled={pending} className="mt-1 w-full">
          {pending ? <Loader2 className="animate-spin" /> : null}
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </div>
  );
}
