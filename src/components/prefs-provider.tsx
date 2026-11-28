"use client";

import { useEffect } from "react";
import { useTheme } from "next-themes";
import { setDatePattern } from "@/lib/format";

/** Applies admin preferences on the client (date format, and theme on a fresh device). */
export function PrefsProvider({ dateFormat, theme, children }: { dateFormat: string; theme: string; children: React.ReactNode }) {
  setDatePattern(dateFormat); // runs during render so children format dates consistently
  const { setTheme } = useTheme();
  useEffect(() => {
    try {
      if (!localStorage.getItem("theme")) setTheme(theme);
    } catch {}
  }, [theme, setTheme]);
  return <>{children}</>;
}
