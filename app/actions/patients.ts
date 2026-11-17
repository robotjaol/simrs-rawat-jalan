"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, formValues, withAction, zodState, type ActionState } from "@/lib/action";
import { patientSchema } from "@/lib/schemas";
import { parseAllergies } from "@/lib/allergy";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["application/pdf", "image/png", "image/jpeg"];

function toRow(data: ReturnType<typeof patientSchema.parse>) {
  const { allergies, ...rest } = data;
  return { ...rest, allergies: parseAllergies(allergies) };
}

export async function createPatient(_state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["registrasi", "admin"], async ({ supabase, profile }) => {
    const values = formValues(formData);
    const parsed = patientSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const { data, error } = await supabase
      .from("patients")
      .insert({ ...toRow(parsed.data), created_by: profile.id })
      .select("id")
      .single();
    if (error) return fail(error, values);
    revalidatePath("/pasien");
    redirect(`/pasien/${data.id}?created=1`);
  });
}

export async function updatePatient(patientId: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["registrasi", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = patientSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const { error } = await supabase.from("patients").update(toRow(parsed.data)).eq("id", patientId);
    if (error) return fail(error, values);
    revalidatePath("/pasien");
    revalidatePath(`/pasien/${patientId}`);
    redirect(`/pasien/${patientId}?updated=1`);
  });
}

export async function uploadPatientDocument(
  patientId: string,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return withAction(["registrasi", "admin"], async ({ supabase, profile }) => {
    const file = formData.get("file");
    const docType = String(formData.get("doc_type") ?? "");
    if (!["ktp", "kartu_bpjs", "kartu_asuransi", "surat_rujukan", "lainnya"].includes(docType)) {
      return { ok: false, message: "Pilih jenis dokumen terlebih dahulu.", fieldErrors: { doc_type: "Jenis dokumen belum dipilih" } };
    }
    if (!(file instanceof File) || file.size === 0) {
      return { ok: false, message: "Pilih berkas yang akan diunggah.", fieldErrors: { file: "Berkas belum dipilih" } };
    }
    if (file.size > MAX_FILE_SIZE) {
      return { ok: false, message: "Ukuran berkas maksimal 5 MB. Kecilkan berkas lalu unggah lagi.", fieldErrors: { file: "Berkas terlalu besar" } };
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      return { ok: false, message: "Gunakan berkas PDF, PNG, atau JPG.", fieldErrors: { file: "Format berkas tidak didukung" } };
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${patientId}/${Date.now()}-${safeName}`;
    const upload = await supabase.storage.from("patient-documents").upload(path, file, { contentType: file.type });
    if (upload.error) return { ok: false, message: "Berkas belum terunggah. Periksa koneksi lalu coba lagi." };
    const { error } = await supabase.from("patient_documents").insert({
      patient_id: patientId,
      doc_type: docType,
      file_path: path,
      file_name: file.name,
      mime_type: file.type,
      size_bytes: file.size,
      uploaded_by: profile.id,
    });
    if (error) {
      await supabase.storage.from("patient-documents").remove([path]);
      return fail(error);
    }
    revalidatePath(`/pasien/${patientId}`);
    return { ok: true, message: "Dokumen pasien tersimpan." };
  });
}

export async function deletePatientDocument(
  patientId: string,
  documentId: string,
  _formData: FormData,
): Promise<ActionState> {
  return withAction(["registrasi", "admin"], async ({ supabase }) => {
    const { data: doc } = await supabase.from("patient_documents").select("file_path").eq("id", documentId).maybeSingle();
    if (!doc) return { ok: false, message: "Dokumen tidak ditemukan." };
    const { error } = await supabase.from("patient_documents").delete().eq("id", documentId);
    if (error) return fail(error);
    await supabase.storage.from("patient-documents").remove([doc.file_path]);
    revalidatePath(`/pasien/${patientId}`);
    return { ok: true, message: "Dokumen dihapus." };
  });
}
