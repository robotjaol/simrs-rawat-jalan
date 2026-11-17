import { unstable_rethrow } from "next/navigation";
import type { ZodError } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import type { Role } from "@/lib/rbac";
import type { Profile } from "@/lib/types";

export type { ActionState } from "@/lib/action-state";
export { initialState } from "@/lib/action-state";
import type { ActionState } from "@/lib/action-state";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Context = { supabase: Supabase; profile: Profile };

export function formValues(formData: FormData) {
  const values: Record<string, string> = {};
  formData.forEach((value, key) => {
    if (typeof value === "string") values[key] = value;
  });
  return values;
}

export function zodState(error: ZodError, values: Record<string, string>): ActionState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors, values };
}

type DbError = { code?: string; message: string };

export function dbMessage(error: DbError) {
  if (error.code === "P0001") return error.message;
  if (error.code === "42501") return "Anda tidak memiliki akses untuk tindakan ini.";
  if (error.code === "23505") {
    if (error.message.includes("patients_nik_key")) return "NIK sudah terdaftar pada pasien lain.";
    if (error.message.includes("visits_one_active_per_day")) return "Pasien sudah terdaftar di poli ini hari ini.";
    return "Data yang sama sudah ada.";
  }
  if (error.code === "23514") return "Ada nilai yang di luar batas yang diizinkan. Periksa kembali isian.";
  if (error.code === "23503") return "Data terkait tidak ditemukan atau masih digunakan.";
  if (error.code === "22P02" || error.code === "22007") return "Format isian belum sesuai.";
  console.error("Database error", error);
  return "Perubahan belum tersimpan karena kendala di server. Coba lagi.";
}

export function fail(error: DbError, values?: Record<string, string>): ActionState {
  return { ok: false, message: dbMessage(error), values };
}

export async function withAction(
  roles: readonly Role[],
  handler: (context: Context) => Promise<ActionState>,
): Promise<ActionState> {
  try {
    const session = await getSession();
    if (!session) return { ok: false, message: "Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan." };
    if (!roles.includes(session.profile.role)) {
      return { ok: false, message: "Anda tidak memiliki akses untuk tindakan ini." };
    }
    const supabase = await createClient();
    return await handler({ supabase, profile: session.profile });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Action error", error);
    return { ok: false, message: "Perubahan belum tersimpan karena kendala di server. Coba lagi." };
  }
}
