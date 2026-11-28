import { format, isValid, parseISO } from "date-fns";
import { formatInTz, todayInTz } from "@/lib/time";

export function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const d = typeof value === "string" ? parseISO(value) : value;
  return isValid(d) ? d : null;
}

let activePattern = "dd MMM yyyy";
/** Called by PrefsProvider so client components follow the admin's date-format preference. */
export function setDatePattern(pattern: string) {
  activePattern = pattern;
}

export function formatDate(value: string | Date | null | undefined, pattern = activePattern) {
  const d = toDate(value);
  return d ? format(d, pattern) : "—";
}

/** Formats a timestamp in the app timezone. */
export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  return formatInTz(value, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
}

export function formatTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  return formatInTz(value, { hour: "2-digit", minute: "2-digit", hour12: true });
}

const CURRENCY_SYMBOLS: Record<string, string> = { BDT: "৳", USD: "$", EUR: "€", GBP: "£", INR: "₹" };

export function currencySymbol(code = "BDT") {
  return CURRENCY_SYMBOLS[code] ?? code;
}

export function formatMoney(amount: number | string | null | undefined, currency = "BDT") {
  const n = Number(amount ?? 0);
  return `${currencySymbol(currency)}${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function todayISO() {
  return todayInTz();
}

export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const TASK_STATUSES = ["todo", "in_progress", "completed", "on_hold"] as const;
export const PROJECT_STATUSES = ["planning", "active", "on_hold", "completed", "cancelled"] as const;

export const LABELS: Record<string, string> = {
  low: "Low", medium: "Medium", high: "High", urgent: "Urgent",
  todo: "To Do", in_progress: "In Progress", completed: "Completed", on_hold: "On Hold",
  planning: "Planning", active: "Active", cancelled: "Cancelled",
  income: "Income", expense: "Expense",
};

export function label(v: string) {
  return LABELS[v] ?? v;
}
