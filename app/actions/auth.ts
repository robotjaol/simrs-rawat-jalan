"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formValues, zodState, type ActionState } from "@/lib/action";
import { loginSchema } from "@/lib/schemas";

function safeNext(value: string | undefined) {
  if (value && value.startsWith("/") && !value.startsWith("//")) return value;
  return "/dashboard";
}

export async function login(_state: ActionState, formData: FormData): Promise<ActionState> {
  const values = formValues(formData);
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) return zodState(parsed.error, { email: values.email ?? "" });

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    // network or server faults are not the user's mistake
    const serviceDown = error.status === undefined || error.status === 0 || error.status >= 500 || /fetch|network/i.test(error.message);
    return {
      ok: false,
      message: serviceDown
        ? "Layanan belum dapat dihubungi. Periksa koneksi lalu coba masuk lagi. Hubungi administrator bila masalah berlanjut."
        : "Email atau kata sandi belum cocok. Periksa kembali lalu coba masuk lagi.",
      values: { email: values.email ?? "" },
    };
  }
  redirect(safeNext(values.next));
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
