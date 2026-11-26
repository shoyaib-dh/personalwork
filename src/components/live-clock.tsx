"use client";
import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { formatInTz } from "@/lib/time";

export function LiveClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-2.5 shadow-xs">
      <Clock className="size-5 text-blue" />
      <div className="leading-tight">
        <p className="font-mono text-lg font-semibold tabular-nums">
          {now ? formatInTz(now, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }) : "--:--:--"}
        </p>
        <p className="text-xs text-muted-foreground">
          {now ? formatInTz(now, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : " "}
        </p>
      </div>
    </div>
  );
}

export function Greeting({ name }: { name: string }) {
  const [text, setText] = useState("Welcome back");
  useEffect(() => {
    const h = Number(formatInTz(new Date(), { hour: "2-digit", hour12: false }));
    setText(h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");
  }, []);
  return <>{text}, {name}</>;
}
