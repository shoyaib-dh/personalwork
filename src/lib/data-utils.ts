export const FIELD_TYPES = ["text", "number", "date", "email", "phone", "dropdown"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export type CField = {
  id: string; label: string; field_key: string; field_type: FieldType; options: string[]; is_required: boolean; position: number;
};

export function slugKey(label: string) {
  return label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "field";
}

export function isRealDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; // rejects 2026-02-30 etc.
}

export type Validated = { ok: true; value: string | number | null } | { ok: false; error: string };

export function validateValue(f: Pick<CField, "label" | "field_type" | "options" | "is_required">, raw: unknown): Validated {
  const s = raw === null || raw === undefined ? "" : String(raw).trim();
  if (s === "") return f.is_required ? { ok: false, error: `${f.label} is required` } : { ok: true, value: null };
  switch (f.field_type) {
    case "number": {
      const n = Number(s.replace(/,/g, ""));
      return Number.isFinite(n) ? { ok: true, value: n } : { ok: false, error: `${f.label} must be a number` };
    }
    case "date": {
      if (!isRealDate(s)) return { ok: false, error: `${f.label} must be a date (YYYY-MM-DD)` };
      return { ok: true, value: s };
    }
    case "email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 254 ? { ok: true, value: s } : { ok: false, error: `${f.label} must be a valid email` };
    case "phone":
      return /^[+()\-.\s\d]{6,24}$/.test(s) ? { ok: true, value: s } : { ok: false, error: `${f.label} must be a valid phone number` };
    case "dropdown": {
      const hit = f.options.find((o) => o.toLowerCase() === s.toLowerCase());
      return hit ? { ok: true, value: hit } : { ok: false, error: `${f.label} must be one of: ${f.options.join(", ")}` };
    }
    default:
      return s.length <= 2000 ? { ok: true, value: s } : { ok: false, error: `${f.label} is too long` };
  }
}
