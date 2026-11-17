"use server";

import { revalidatePath } from "next/cache";
import { fail, formValues, withAction, zodState, type ActionState } from "@/lib/action";
import {
  diagnosisSchema,
  labOrderSchema,
  prescriptionItemSchema,
  procedureSchema,
  soapSchema,
  vitalsSchema,
} from "@/lib/schemas";
import { findAllergyConflict } from "@/lib/allergy";

function refresh(visitId: string) {
  revalidatePath(`/pemeriksaan/${visitId}`);
  revalidatePath("/pemeriksaan");
}

export async function openEncounter(visitId: string): Promise<ActionState> {
  return withAction(["perawat", "dokter", "admin"], async ({ supabase }) => {
    const { error } = await supabase.rpc("ensure_encounter", { p_visit_id: visitId });
    if (error) return fail(error);
    refresh(visitId);
    return { ok: true, message: "Lembar pemeriksaan dibuka." };
  });
}

export async function saveVitals(
  encounterId: string,
  visitId: string,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return withAction(["perawat", "dokter", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = vitalsSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const data = parsed.data;
    if (data.systolic === null && data.diastolic === null && data.heart_rate === null && data.temperature === null) {
      return { ok: false, message: "Isi minimal satu tanda vital sebelum menyimpan.", values };
    }
    if ((data.systolic === null) !== (data.diastolic === null)) {
      return {
        ok: false,
        message: "Isi tekanan darah sistolik dan diastolik bersamaan.",
        fieldErrors: { [data.systolic === null ? "systolic" : "diastolic"]: "Lengkapi pasangan tekanan darah" },
        values,
      };
    }
    if (data.systolic !== null && data.diastolic !== null && data.systolic <= data.diastolic) {
      return {
        ok: false,
        message: "Sistolik harus lebih besar dari diastolik.",
        fieldErrors: { systolic: "Sistolik harus lebih besar dari diastolik" },
        values,
      };
    }
    const { error } = await supabase.from("encounters").update(data).eq("id", encounterId);
    if (error) return fail(error, values);
    refresh(visitId);
    return { ok: true, message: "Tanda vital tersimpan." };
  });
}

export async function saveSoap(
  encounterId: string,
  visitId: string,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return withAction(["dokter", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = soapSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const { error } = await supabase.from("encounters").update(parsed.data).eq("id", encounterId);
    if (error) return fail(error, values);
    refresh(visitId);
    return { ok: true, message: "Catatan SOAP tersimpan." };
  });
}

export async function addDiagnosis(
  encounterId: string,
  visitId: string,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return withAction(["dokter", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = diagnosisSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const code = parsed.data.icd10.split(" ")[0].trim().toUpperCase();
    const { data: icd } = await supabase.from("icd10_codes").select("code").eq("code", code).eq("is_active", true).maybeSingle();
    if (!icd) {
      return {
        ok: false,
        message: "Kode diagnosis belum ada di daftar ICD-10. Pilih dari saran yang muncul saat mengetik.",
        fieldErrors: { icd10: "Pilih kode dari daftar saran" },
        values,
      };
    }
    const { count } = await supabase
      .from("encounter_diagnoses")
      .select("id", { count: "exact", head: true })
      .eq("encounter_id", encounterId)
      .eq("is_primary", true);
    const makePrimary = parsed.data.is_primary === "on" || (count ?? 0) === 0;
    const { error } = await supabase.from("encounter_diagnoses").insert({
      encounter_id: encounterId,
      icd10_code: code,
      is_primary: makePrimary,
      notes: parsed.data.notes,
    });
    if (error) return fail(error, values);
    refresh(visitId);
    return { ok: true, message: `Diagnosis ${code} ditambahkan.` };
  });
}

export async function setPrimaryDiagnosis(
  encounterId: string,
  visitId: string,
  diagnosisId: string,
): Promise<ActionState> {
  return withAction(["dokter", "admin"], async ({ supabase }) => {
    const reset = await supabase.from("encounter_diagnoses").update({ is_primary: false }).eq("encounter_id", encounterId);
    if (reset.error) return fail(reset.error);
    const { error } = await supabase.from("encounter_diagnoses").update({ is_primary: true }).eq("id", diagnosisId);
    if (error) return fail(error);
    refresh(visitId);
    return { ok: true, message: "Diagnosis utama diperbarui." };
  });
}

export async function removeDiagnosis(visitId: string, diagnosisId: string, _formData: FormData): Promise<ActionState> {
  return withAction(["dokter", "admin"], async ({ supabase }) => {
    const { error } = await supabase.from("encounter_diagnoses").delete().eq("id", diagnosisId);
    if (error) return fail(error);
    refresh(visitId);
    return { ok: true, message: "Diagnosis dihapus." };
  });
}

export async function addProcedure(
  encounterId: string,
  visitId: string,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return withAction(["dokter", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = procedureSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const { error } = await supabase.from("encounter_procedures").insert({
      encounter_id: encounterId,
      service_id: parsed.data.service_id,
      quantity: parsed.data.quantity,
      notes: parsed.data.notes,
    });
    if (error) return fail(error, values);
    refresh(visitId);
    return { ok: true, message: "Tindakan ditambahkan dan masuk ke tagihan." };
  });
}

export async function removeProcedure(visitId: string, procedureId: string, _formData: FormData): Promise<ActionState> {
  return withAction(["dokter", "admin"], async ({ supabase }) => {
    const { error } = await supabase.from("encounter_procedures").delete().eq("id", procedureId);
    if (error) return fail(error);
    refresh(visitId);
    return { ok: true, message: "Tindakan dihapus dari tagihan." };
  });
}

export async function addPrescriptionItem(
  encounterId: string,
  visitId: string,
  patientId: string,
  doctorId: string,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return withAction(["dokter", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = prescriptionItemSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);

    const [{ data: medicine }, { data: patient }] = await Promise.all([
      supabase.from("medicines").select("name, generic_name, is_active").eq("id", parsed.data.medicine_id).maybeSingle(),
      supabase.from("patients").select("allergies").eq("id", patientId).maybeSingle(),
    ]);
    if (!medicine || !medicine.is_active) return { ok: false, message: "Obat tidak ditemukan atau nonaktif.", values };

    const conflict = findAllergyConflict((patient?.allergies as string[]) ?? [], medicine.name, medicine.generic_name);
    if (conflict && parsed.data.confirm_allergy !== "on") {
      return {
        ok: false,
        message: `Pasien tercatat alergi terhadap ${conflict}. ${medicine.name} dapat memicu reaksi. Centang konfirmasi jika Anda sudah menimbang risikonya.`,
        extra: { allergyConflict: conflict },
        values,
      };
    }

    let { data: rx } = await supabase.from("prescriptions").select("id").eq("encounter_id", encounterId).maybeSingle();
    if (!rx) {
      const created = await supabase
        .from("prescriptions")
        .insert({ encounter_id: encounterId, visit_id: visitId, patient_id: patientId, doctor_id: doctorId })
        .select("id")
        .single();
      if (created.error) return fail(created.error, values);
      rx = created.data;
    }
    const { error } = await supabase.from("prescription_items").insert({
      prescription_id: rx!.id,
      medicine_id: parsed.data.medicine_id,
      quantity: parsed.data.quantity,
      dosage: parsed.data.dosage,
    });
    if (error) return fail(error, values);
    refresh(visitId);
    return { ok: true, message: `${medicine.name} ditambahkan ke resep.` };
  });
}

export async function removePrescriptionItem(visitId: string, itemId: string, _formData: FormData): Promise<ActionState> {
  return withAction(["dokter", "admin"], async ({ supabase }) => {
    const { error } = await supabase.from("prescription_items").delete().eq("id", itemId);
    if (error) return fail(error);
    refresh(visitId);
    return { ok: true, message: "Obat dihapus dari resep." };
  });
}

export async function orderLab(
  encounterId: string,
  visitId: string,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return withAction(["dokter", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = labOrderSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const testIds = formData.getAll("test_ids").map(String).filter(Boolean);
    if (testIds.length === 0) {
      return { ok: false, message: "Pilih minimal satu jenis pemeriksaan laboratorium.", values };
    }
    const { error } = await supabase.rpc("create_lab_order", {
      p_encounter_id: encounterId,
      p_test_ids: testIds,
      p_note: parsed.data.clinical_note,
    });
    if (error) return fail(error, values);
    refresh(visitId);
    revalidatePath("/laboratorium");
    return { ok: true, message: "Order laboratorium dikirim." };
  });
}

export async function cancelLabOrder(visitId: string, orderId: string, _formData: FormData): Promise<ActionState> {
  return withAction(["dokter", "admin"], async ({ supabase }) => {
    const { error } = await supabase.rpc("cancel_lab_order", { p_order_id: orderId });
    if (error) return fail(error);
    refresh(visitId);
    revalidatePath("/laboratorium");
    return { ok: true, message: "Order laboratorium dibatalkan." };
  });
}

export async function finalizeEncounter(encounterId: string, visitId: string, _formData: FormData): Promise<ActionState> {
  return withAction(["dokter", "admin"], async ({ supabase }) => {
    const { error } = await supabase.rpc("finalize_encounter", { p_encounter_id: encounterId });
    if (error) return fail(error);
    refresh(visitId);
    revalidatePath("/antrean");
    revalidatePath("/farmasi");
    revalidatePath("/billing");
    revalidatePath("/dashboard");
    return { ok: true, message: "Pemeriksaan selesai. Rekam medis dikunci." };
  });
}
