import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_50%_0%,color-mix(in_oklab,var(--blue)_16%,transparent),transparent)]" />
      <div className="w-full max-w-sm">
        <LoginForm next={next} />
        <p className="mt-6 text-center text-xs text-muted-foreground">Private workspace · Authorized access only</p>
      </div>
    </main>
  );
}
