"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, formValues, withAction, zodState, type ActionState } from "@/lib/action";
import { visitSchema } from "@/lib/schemas";
import type { VisitStatus } from "@/lib/types";

export async function registerVisit(_state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["registrasi", "admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = visitSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const { data, error } = await supabase.rpc("register_visit", {
      p_patient_id: parsed.data.patient_id,
      p_poli_id: parsed.data.poli_id,
      p_doctor_id: parsed.data.doctor_id,
      p_payer_id: parsed.data.payer_id,
      p_complaint: parsed.data.complaint,
      p_member_no: parsed.data.member_no,
    });
    if (error) return fail(error, values);
    revalidatePath("/antrean");
    revalidatePath("/dashboard");
    redirect(`/antrean?registered=${encodeURIComponent((data as { queue_code: string }).queue_code)}`);
  });
}

async function changeStatus(visitId: string, status: VisitStatus, reason?: string): Promise<ActionState> {
  return withAction(["registrasi", "perawat", "dokter", "admin"], async ({ supabase }) => {
    const { error } = await supabase.rpc("update_visit_status", {
      p_visit_id: visitId,
      p_status: status,
      p_reason: reason ?? null,
    });
    if (error) return fail(error);
    revalidatePath("/antrean");
    revalidatePath("/pemeriksaan");
    revalidatePath("/dashboard");
    revalidatePath(`/pemeriksaan/${visitId}`);
    return { ok: true, message: "Status kunjungan diperbarui." };
  });
}

export async function callVisit(visitId: string): Promise<ActionState> {
  return changeStatus(visitId, "dipanggil");
}

export async function startExam(visitId: string): Promise<ActionState> {
  return changeStatus(visitId, "diperiksa");
}

export async function markNoShow(visitId: string, _formData: FormData): Promise<ActionState> {
  return changeStatus(visitId, "tidak_hadir");
}

export async function cancelVisit(visitId: string, formData: FormData): Promise<ActionState> {
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { ok: false, message: "Isi alasan pembatalan minimal 3 karakter." };
  return changeStatus(visitId, "batal", reason);
}
