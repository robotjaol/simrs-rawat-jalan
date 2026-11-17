"use server";

import { revalidatePath } from "next/cache";
import { fail, formValues, withAction, zodState, type ActionState } from "@/lib/action";
import { discountSchema, paymentSchema } from "@/lib/schemas";

function refresh(invoiceId: string) {
  revalidatePath("/billing");
  revalidatePath(`/billing/${invoiceId}`);
  revalidatePath("/dashboard");
  revalidatePath("/laporan");
}

export async function saveDiscount(invoiceId: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["kasir", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = discountSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const { error } = await supabase.rpc("set_invoice_discount", {
      p_invoice_id: invoiceId,
      p_discount: parsed.data.discount,
      p_reason: parsed.data.reason,
    });
    if (error) return fail(error, values);
    refresh(invoiceId);
    return { ok: true, message: "Diskon tersimpan." };
  });
}

export async function savePayment(invoiceId: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["kasir", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = paymentSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const { error } = await supabase.rpc("record_payment", {
      p_invoice_id: invoiceId,
      p_amount: parsed.data.amount,
      p_method: parsed.data.method,
      p_reference: parsed.data.reference,
      p_note: parsed.data.note,
    });
    if (error) return fail(error, values);
    refresh(invoiceId);
    return { ok: true, message: "Pembayaran tercatat." };
  });
}
