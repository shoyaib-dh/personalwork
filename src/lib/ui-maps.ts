export type BadgeTone = "default" | "secondary" | "outline" | "success" | "warning" | "danger" | "info";

export const priorityTone: Record<string, BadgeTone> = { low: "secondary", medium: "info", high: "warning", urgent: "danger" };
export const statusTone: Record<string, BadgeTone> = {
  todo: "secondary", in_progress: "info", completed: "success", on_hold: "warning",
  planning: "secondary", active: "info", cancelled: "danger",
};
