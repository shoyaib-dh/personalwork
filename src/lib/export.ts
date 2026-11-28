import "server-only";
import ExcelJS from "exceljs";

export type Cell = string | number | boolean | null | undefined;

/** Neutralise spreadsheet formula injection for text cells. */
function safe(v: Cell): Cell {
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(v)) return `'${v}`;
  return v;
}

export function toCsv(rows: Cell[][]): string {
  const esc = (v: Cell) => {
    const s = v === null || v === undefined ? "" : String(safe(v));
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
}

export async function toXlsx(sheet: string, rows: Cell[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheet.slice(0, 31));
  rows.forEach((r) => ws.addRow(r.map((v) => safe(v) ?? null)));
  if (rows.length) {
    ws.getRow(1).font = { bold: true };
    ws.columns.forEach((c, i) => {
      const max = Math.max(...rows.slice(0, 200).map((r) => String(r[i] ?? "").length), 8);
      c.width = Math.min(48, max + 2);
    });
    ws.views = [{ state: "frozen", ySplit: 1 }];
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function fileResponse(format: string, base: string, rows: Cell[][]) {
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "xlsx") {
    const buf = await toXlsx(base, rows);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${base}-${stamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${base}-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
