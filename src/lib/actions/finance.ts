"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth/guard";
import { fail, guarded, logActivity, ok, optionalDate, optionalText, zodMessage, type ActionResult } from "@/lib/action";
import { formatMoney } from "@/lib/format";
import { todayInTz } from "@/lib/time";

const txSchema = z.object({
  type: z.enum(["income", "expense"]),
  amount: z.coerce.number().positive("Amount must be greater than zero").max(999_999_999_999),
  category: z.string().trim().min(1, "Category is required").max(60),
  payment_method: z.string().trim().min(1).max(40).default("Cash"),
  description: optionalText,
  transaction_date: optionalDate,
});

export async function saveTransactionAction(input: unknown, id?: string): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const parsed = txSchema.safeParse(input);
    if (!parsed.success) return fail(zodMessage(parsed.error));
    const v = parsed.data;
    const row = {
      type: v.type, amount: v.amount, category: v.category, payment_method: v.payment_method,
      description: v.description ?? null, transaction_date: v.transaction_date ?? todayInTz(),
    };
    const summary = `${v.type === "income" ? "income" : "expense"} of ${formatMoney(v.amount, admin.preferences.currency)} (${v.category})`;
    if (id) {
      const { error } = await db().from("transactions").update(row).eq("id", id).eq("admin_id", admin.id);
      if (error) return fail("Could not update transaction.");
      await logActivity(admin.id, "transaction_updated", "transaction", id, `Updated ${summary}`);
      revalidatePath("/", "layout");
      return ok("Transaction updated", { id });
    }
    const { data, error } = await db().from("transactions").insert({ ...row, admin_id: admin.id }).select("id").single();
    if (error || !data) return fail("Could not save transaction.");
    await logActivity(admin.id, "transaction_created", "transaction", data.id, `Recorded ${summary}`);
    revalidatePath("/", "layout");
    return ok("Transaction saved", { id: data.id });
  });
}

export async function deleteTransactionAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await requireAdmin();
    const { data } = await db().from("transactions").select("type, amount, category").eq("id", id).eq("admin_id", admin.id).maybeSingle();
    if (!data) return fail("Transaction not found.");
    await db().from("transactions").delete().eq("id", id).eq("admin_id", admin.id);
    await logActivity(admin.id, "transaction_deleted", "transaction", id, `Deleted ${data.type} of ${formatMoney(data.amount, admin.preferences.currency)} (${data.category})`);
    revalidatePath("/", "layout");
    return ok("Transaction deleted");
  });
}
