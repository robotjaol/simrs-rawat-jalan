"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, formValues, withAction, zodState, type ActionState } from "@/lib/action";
import { medicineSchema, stockSchema } from "@/lib/schemas";

function refresh(rxId?: string) {
  revalidatePath("/farmasi");
  revalidatePath("/farmasi/stok");
  revalidatePath("/billing");
  revalidatePath("/dashboard");
  if (rxId) revalidatePath(`/farmasi/${rxId}`);
}

export async function processPrescription(rxId: string): Promise<ActionState> {
  return withAction(["apoteker", "admin"], async ({ supabase }) => {
    const { error } = await supabase.rpc("set_prescription_status", { p_rx_id: rxId, p_status: "diproses" });
    if (error) return fail(error);
    refresh(rxId);
    return { ok: true, message: "Resep mulai diproses." };
  });
}

export async function dispensePrescription(rxId: string, _formData: FormData): Promise<ActionState> {
  return withAction(["apoteker", "admin"], async ({ supabase }) => {
    const { error } = await supabase.rpc("dispense_prescription", { p_rx_id: rxId });
    if (error) return fail(error);
    refresh(rxId);
    return { ok: true, message: "Obat diserahkan. Stok dan tagihan sudah diperbarui." };
  });
}

export async function cancelPrescription(rxId: string, _formData: FormData): Promise<ActionState> {
  return withAction(["apoteker", "dokter", "admin"], async ({ supabase }) => {
    const { error } = await supabase.rpc("set_prescription_status", { p_rx_id: rxId, p_status: "batal" });
    if (error) return fail(error);
    refresh(rxId);
    return { ok: true, message: "Resep dibatalkan." };
  });
}

export async function createMedicine(_state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["apoteker", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = medicineSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const { error } = await supabase.from("medicines").insert({ ...parsed.data, code: parsed.data.code.toUpperCase() });
    if (error) return fail(error, values);
    refresh();
    redirect("/farmasi/stok?created=1");
  });
}

export async function updateMedicine(medicineId: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["apoteker", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = medicineSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const { error } = await supabase
      .from("medicines")
      .update({ ...parsed.data, code: parsed.data.code.toUpperCase(), is_active: values.is_active === "on" })
      .eq("id", medicineId);
    if (error) return fail(error, values);
    refresh();
    revalidatePath(`/farmasi/stok/${medicineId}`);
    return { ok: true, message: "Data obat diperbarui." };
  });
}

export async function adjustStock(medicineId: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["apoteker", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = stockSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    if (parsed.data.quantity === 0) {
      return { ok: false, message: "Jumlah tidak boleh nol.", fieldErrors: { quantity: "Isi jumlah selain nol" }, values };
    }
    if (parsed.data.movement_type === "masuk" && parsed.data.quantity < 0) {
      return { ok: false, message: "Stok masuk harus berjumlah positif.", fieldErrors: { quantity: "Isi jumlah positif" }, values };
    }
    const { error } = await supabase.rpc("adjust_stock", {
      p_medicine_id: medicineId,
      p_type: parsed.data.movement_type,
      p_quantity: parsed.data.quantity,
      p_note: parsed.data.note,
    });
    if (error) return fail(error, values);
    refresh();
    revalidatePath(`/farmasi/stok/${medicineId}`);
    return { ok: true, message: "Stok diperbarui dan tercatat di riwayat." };
  });
}
