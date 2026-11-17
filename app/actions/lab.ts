"use server";

import { revalidatePath } from "next/cache";
import { fail, withAction, type ActionState } from "@/lib/action";
import { parseNumber } from "@/lib/clinical";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["application/pdf", "image/png", "image/jpeg"];

function refresh(orderId: string) {
  revalidatePath("/laboratorium");
  revalidatePath(`/laboratorium/${orderId}`);
  revalidatePath("/dashboard");
}

export async function saveLabResults(orderId: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["analis_lab", "admin"], async ({ supabase }) => {
    const itemIds = formData.getAll("item_id").map(String);
    let saved = 0;
    const fieldErrors: Record<string, string> = {};
    for (const itemId of itemIds) {
      const value = String(formData.get(`value_${itemId}`) ?? "").trim();
      if (value === "") continue;
      const note = String(formData.get(`note_${itemId}`) ?? "");
      const numeric = String(formData.get(`numeric_${itemId}`) ?? "") === "1" ? parseNumber(value) : null;
      if (String(formData.get(`numeric_${itemId}`) ?? "") === "1" && numeric === null) {
        fieldErrors[`value_${itemId}`] = "Isi angka, contoh 12,5";
        continue;
      }
      const { error } = await supabase.rpc("save_lab_result", {
        p_item_id: itemId,
        p_value: value,
        p_numeric: numeric,
        p_note: note,
      });
      if (error) return fail(error);
      saved += 1;
    }
    refresh(orderId);
    if (Object.keys(fieldErrors).length > 0) {
      return { ok: false, message: "Sebagian hasil berupa angka belum valid. Perbaiki yang ditandai.", fieldErrors };
    }
    if (saved === 0) return { ok: false, message: "Isi minimal satu hasil pemeriksaan sebelum menyimpan." };
    return { ok: true, message: `${saved} hasil pemeriksaan tersimpan.` };
  });
}

export async function completeLabOrder(orderId: string, _formData: FormData): Promise<ActionState> {
  return withAction(["analis_lab", "admin"], async ({ supabase }) => {
    const { error } = await supabase.rpc("complete_lab_order", { p_order_id: orderId });
    if (error) return fail(error);
    refresh(orderId);
    revalidatePath("/billing");
    return { ok: true, message: "Hasil laboratorium diverifikasi dan dikirim ke dokter." };
  });
}

export async function uploadLabAttachment(orderId: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["analis_lab", "admin"], async ({ supabase, profile }) => {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, message: "Pilih berkas hasil yang akan diunggah.", fieldErrors: { file: "Berkas belum dipilih" } };
    }
    if (file.size > MAX_FILE_SIZE) {
      return { ok: false, message: "Ukuran berkas maksimal 5 MB. Kecilkan berkas lalu unggah lagi.", fieldErrors: { file: "Berkas terlalu besar" } };
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      return { ok: false, message: "Gunakan berkas PDF, PNG, atau JPG.", fieldErrors: { file: "Format berkas tidak didukung" } };
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${orderId}/${Date.now()}-${safeName}`;
    const upload = await supabase.storage.from("lab-attachments").upload(path, file, { contentType: file.type });
    if (upload.error) return { ok: false, message: "Berkas belum terunggah. Periksa koneksi lalu coba lagi." };
    const { error } = await supabase.from("lab_attachments").insert({
      lab_order_id: orderId,
      file_path: path,
      file_name: file.name,
      mime_type: file.type,
      size_bytes: file.size,
      uploaded_by: profile.id,
    });
    if (error) {
      await supabase.storage.from("lab-attachments").remove([path]);
      return fail(error);
    }
    refresh(orderId);
    return { ok: true, message: "Berkas hasil laboratorium tersimpan." };
  });
}

export async function deleteLabAttachment(orderId: string, attachmentId: string, _formData: FormData): Promise<ActionState> {
  return withAction(["analis_lab", "admin"], async ({ supabase }) => {
    const { data: row } = await supabase.from("lab_attachments").select("file_path").eq("id", attachmentId).maybeSingle();
    if (!row) return { ok: false, message: "Berkas tidak ditemukan." };
    const { error } = await supabase.from("lab_attachments").delete().eq("id", attachmentId);
    if (error) return fail(error);
    await supabase.storage.from("lab-attachments").remove([row.file_path]);
    refresh(orderId);
    return { ok: true, message: "Berkas dihapus." };
  });
}
