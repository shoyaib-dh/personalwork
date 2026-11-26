"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action";

/** Runs a server action, shows a toast for the outcome and refreshes server data. */
export function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();

  function run<T>(
    fn: () => Promise<ActionResult<T>>,
    opts: { success?: string; refresh?: boolean; onDone?: (r: Extract<ActionResult<T>, { ok: true }>) => void } = {},
  ) {
    start(async () => {
      try {
        const r = await fn();
        if (r.ok) {
          const msg = opts.success ?? r.message;
          if (msg) toast.success(msg);
          opts.onDone?.(r);
          if (opts.refresh !== false) router.refresh();
        } else {
          toast.error(r.error);
        }
      } catch {
        toast.error("Something went wrong. Please try again.");
      }
    });
  }
  return { run, pending };
}
