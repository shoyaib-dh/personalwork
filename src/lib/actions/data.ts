"use server";

import { revalidatePath } from "next/cache";
import Papa from "papaparse";
import ExcelJS from "exceljs";
import { z } from "zod";
import { db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth/guard";
import { fail, guarded, logActivity, ok, optionalText, zodMessage, type ActionResult } from "@/lib/action";
import { FIELD_TYPES, slugKey, validateValue, type CField } from "@/lib/data-utils";

const FIELD_COLS = "id, label, field_key, field_type, options, is_required, position";
const MAX_IMPORT_ROWS = 5000;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

const categorySchema = z.object({ name: z.string().trim().min(1, "Name is required").max(80), description: optionalText });

export async function saveDataCategoryAction(input: unknown, id?: string): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = categorySchema.safeParse(input);
    if (!parsed.success) return fail(zodMessage(parsed.error));
    const row = { name: parsed.data.name, description: parsed.data.description ?? null };
    const q = id ? db().from("data_categories").update(row).eq("id", id).eq("admin_id", admin.id) : db().from("data_categories").insert({ ...row, admin_id: admin.id });
    const { data, error } = await q.select("id").single();
    if (error || !data) return fail(error?.code === "23505" ? "A category with that name already exists." : "Could not save category.");
    await logActivity(admin.id, id ? "data_category_updated" : "data_category_created", "data_category", data.id, `${id ? "Updated" : "Created"} data category "${row.name}"`);
    revalidatePath("/data");
    return ok(id ? "Category updated" : "Category created", { id: data.id });
  });
}

export async function deleteDataCategoryAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const { data } = await db().from("data_categories").select("name").eq("id", id).eq("admin_id", admin.id).maybeSingle();
    if (!data) return fail("Category not found.");
    await db().from("data_categories").delete().eq("id", id).eq("admin_id", admin.id);
    await logActivity(admin.id, "data_category_deleted", "data_category", id, `Deleted data category "${data.name}" and its records`);
    revalidatePath("/data");
    return ok("Category deleted");
  });
}

const fieldSchema = z.object({
  label: z.string().trim().min(1, "Field name is required").max(60),
  field_type: z.enum(FIELD_TYPES),
  options: z.string().max(2000).optional().default(""),
  is_required: z.boolean().default(false),
});

export async function saveFieldAction(categoryId: string, input: unknown, id?: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = fieldSchema.safeParse(input);
    if (!parsed.success) return fail(zodMessage(parsed.error));
    const v = parsed.data;
    const options = v.field_type === "dropdown" ? Array.from(new Set(v.options.split(/[\n,]/).map((o) => o.trim()).filter(Boolean))).slice(0, 100) : [];
    if (v.field_type === "dropdown" && options.length < 1) return fail("Add at least one dropdown option.");

    const { data: cat } = await db().from("data_categories").select("id").eq("id", categoryId).eq("admin_id", admin.id).maybeSingle();
    if (!cat) return fail("Category not found.");

    if (id) {
      const { error } = await db().from("custom_fields").update({ label: v.label, field_type: v.field_type, options, is_required: v.is_required }).eq("id", id).eq("admin_id", admin.id);
      if (error) return fail("Could not update field.");
    } else {
      const { data: existing } = await db().from("custom_fields").select("field_key, position").eq("category_id", categoryId).eq("admin_id", admin.id);
      const keys = new Set((existing ?? []).map((f) => f.field_key));
      let key = slugKey(v.label), n = 2;
      while (keys.has(key)) key = `${slugKey(v.label)}_${n++}`;
      const position = Math.max(-1, ...(existing ?? []).map((f) => f.position)) + 1;
      const { error } = await db().from("custom_fields").insert({ admin_id: admin.id, category_id: categoryId, label: v.label, field_key: key, field_type: v.field_type, options, is_required: v.is_required, position });
      if (error) return fail("Could not create field.");
    }
    revalidatePath("/data");
    return ok(id ? "Field updated" : "Field added");
  });
}

export async function deleteFieldAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    await db().from("custom_fields").delete().eq("id", id).eq("admin_id", admin.id);
    revalidatePath("/data");
    return ok("Field deleted");
  });
}

async function loadFields(adminId: string, categoryId: string): Promise<CField[]> {
  const { data } = await db().from("custom_fields").select(FIELD_COLS).eq("admin_id", adminId).eq("category_id", categoryId).order("position");
  return (data ?? []) as CField[];
}

export async function saveRecordAction(categoryId: string, input: { title: string; values: Record<string, unknown> }, id?: string): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const title = String(input?.title ?? "").trim();
    if (!title) return fail("Title is required.");
    if (title.length > 200) return fail("Title is too long.");

    const fields = await loadFields(admin.id, categoryId);
    const data: Record<string, string | number | null> = {};
    for (const f of fields) {
      const r = validateValue(f, input.values?.[f.field_key]);
      if (!r.ok) return fail(r.error);
      data[f.field_key] = r.value;
    }

    if (id) {
      const { error } = await db().from("custom_records").update({ title, data }).eq("id", id).eq("admin_id", admin.id).eq("category_id", categoryId);
      if (error) return fail("Could not update record.");
      await logActivity(admin.id, "record_updated", "record", id, `Updated record "${title}"`);
      revalidatePath("/data");
      return ok("Record updated", { id });
    }
    const { data: row, error } = await db().from("custom_records").insert({ admin_id: admin.id, category_id: categoryId, title, data }).select("id").single();
    if (error || !row) return fail("Could not save record.");
    await logActivity(admin.id, "record_created", "record", row.id, `Added record "${title}"`);
    revalidatePath("/data");
    return ok("Record added", { id: row.id });
  });
}

export async function deleteRecordAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const { data } = await db().from("custom_records").select("title").eq("id", id).eq("admin_id", admin.id).maybeSingle();
    if (!data) return fail("Record not found.");
    await db().from("custom_records").delete().eq("id", id).eq("admin_id", admin.id);
    await logActivity(admin.id, "record_deleted", "record", id, `Deleted record "${data.title}"`);
    revalidatePath("/data");
    return ok("Record deleted");
  });
}

function cellToString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("result" in o) return cellToString(o.result);
    if ("text" in o) return cellToString(o.text);
    if ("richText" in o && Array.isArray(o.richText)) return o.richText.map((r: { text?: string }) => r.text ?? "").join("");
    return "";
  }
  return String(v).trim();
}

async function parseSheet(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer() as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const rows: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals = (row.values as unknown[]).slice(1);
      rows.push(vals.map(cellToString));
    });
    return rows;
  }
  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    const text = (await file.text()).replace(/^﻿/, "");
    return (Papa.parse<string[]>(text, { skipEmptyLines: true }).data).map((r) => r.map(cellToString));
  }
  throw new Error("Unsupported file type. Upload a .csv or .xlsx file.");
}

export type ImportResult = { imported: number; skipped: number; errors: string[]; createdFields: string[] };

export async function importRecordsAction(formData: FormData): Promise<ActionResult<ImportResult>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const categoryId = String(formData.get("category_id") ?? "");
    const createMissing = formData.get("create_missing") === "on";
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return fail("Choose a CSV or Excel (.xlsx) file.");
    if (file.size > MAX_IMPORT_BYTES) return fail("File is larger than 5 MB.");

    const { data: cat } = await db().from("data_categories").select("name").eq("id", categoryId).eq("admin_id", admin.id).maybeSingle();
    if (!cat) return fail("Category not found.");

    const rows = await parseSheet(file);
    if (rows.length < 2) return fail("The file needs a header row and at least one data row.");
    if (rows.length - 1 > MAX_IMPORT_ROWS) return fail(`Too many rows (max ${MAX_IMPORT_ROWS}).`);

    const headers = rows[0].map((h) => h.trim());
    let fields = await loadFields(admin.id, categoryId);
    const createdFields: string[] = [];

    const titleIdx = (() => { const i = headers.findIndex((h) => h.toLowerCase() === "title" || h.toLowerCase() === "name"); return i >= 0 ? i : 0; })();
    const findField = (h: string) => fields.find((f) => f.label.toLowerCase() === h.toLowerCase() || f.field_key === slugKey(h));

    if (createMissing) {
      const keys = new Set(fields.map((f) => f.field_key));
      let position = Math.max(-1, ...fields.map((f) => f.position)) + 1;
      for (let i = 0; i < headers.length; i++) {
        const h = headers[i];
        if (i === titleIdx || !h || findField(h)) continue;
        let key = slugKey(h), n = 2;
        while (keys.has(key)) key = `${slugKey(h)}_${n++}`;
        keys.add(key);
        const { error } = await db().from("custom_fields").insert({ admin_id: admin.id, category_id: categoryId, label: h.slice(0, 60), field_key: key, field_type: "text", options: [], is_required: false, position: position++ });
        if (!error) createdFields.push(h);
      }
      fields = await loadFields(admin.id, categoryId);
    }

    const colMap = headers.map((h, i) => (i === titleIdx ? null : findField(h) ?? null));
    const toInsert: { admin_id: string; category_id: string; title: string; data: Record<string, string | number | null> }[] = [];
    const errors: string[] = [];
    let skipped = 0;

    rows.slice(1).forEach((row, ri) => {
      const title = (row[titleIdx] ?? "").trim();
      if (!title) { skipped++; if (errors.length < 5) errors.push(`Row ${ri + 2}: title is empty`); return; }
      const data: Record<string, string | number | null> = {};
      let bad: string | null = null;
      for (const f of fields) {
        const ci = colMap.findIndex((m) => m?.id === f.id);
        const r = validateValue(f, ci >= 0 ? row[ci] : "");
        if (!r.ok) { bad = r.error; break; }
        data[f.field_key] = r.value;
      }
      if (bad) { skipped++; if (errors.length < 5) errors.push(`Row ${ri + 2}: ${bad}`); return; }
      toInsert.push({ admin_id: admin.id, category_id: categoryId, title: title.slice(0, 200), data });
    });

    for (let i = 0; i < toInsert.length; i += 500) {
      const { error } = await db().from("custom_records").insert(toInsert.slice(i, i + 500));
      if (error) return fail("Import failed while saving rows. Nothing after this batch was imported.");
    }
    if (toInsert.length) await logActivity(admin.id, "records_imported", "record", null, `Imported ${toInsert.length} records into "${cat.name}"`);
    revalidatePath("/data");
    return ok(`Imported ${toInsert.length} record${toInsert.length === 1 ? "" : "s"}`, { imported: toInsert.length, skipped, errors, createdFields });
  });
}
