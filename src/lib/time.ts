/** Timezone helpers. The app renders and buckets dates in one configured timezone. */
export const APP_TZ = process.env.NEXT_PUBLIC_APP_TIMEZONE || "Asia/Dhaka";

function parts(date: Date, tz = APP_TZ) {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(date);
  return Object.fromEntries(p.map((x) => [x.type, x.value])) as Record<string, string>;
}

function offsetMs(date: Date, tz = APP_TZ) {
  const m = parts(date, tz);
  return Date.UTC(+m.year, +m.month - 1, +m.day, +m.hour, +m.minute, +m.second) - Math.floor(date.getTime() / 1000) * 1000;
}

/** yyyy-MM-dd for "now" (or a given date) in the app timezone. */
export function todayInTz(date = new Date()) {
  const m = parts(date);
  return `${m.year}-${m.month}-${m.day}`;
}

/** UTC instant at which the given yyyy-MM-dd begins in the app timezone. */
export function startOfDayInTz(day: string) {
  const [y, mo, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, mo - 1, d);
  return new Date(guess - offsetMs(new Date(guess)));
}

/** UTC instant at which the day after `day` begins (exclusive end). */
export function endOfDayInTz(day: string) {
  const [y, mo, d] = day.split("-").map(Number);
  return startOfDayInTz(new Date(Date.UTC(y, mo - 1, d + 1)).toISOString().slice(0, 10));
}

export function addDaysStr(day: string, n: number) {
  const [y, mo, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d + n)).toISOString().slice(0, 10);
}

export function monthStartStr(day: string) {
  return `${day.slice(0, 7)}-01`;
}

export function formatInTz(value: string | Date, opts: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: APP_TZ, ...opts }).format(typeof value === "string" ? new Date(value) : value);
}
