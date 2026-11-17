"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, formValues, withAction, zodState, type ActionState } from "@/lib/action";
import { createAdminClient } from "@/lib/supabase/admin";
import { scheduleSchema, userCreateSchema, userUpdateSchema } from "@/lib/schemas";
import { findEntity } from "@/lib/master";

export async function createUser(_state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["admin"], async () => {
    const values = formValues(formData);
    const parsed = userCreateSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, { ...values, password: "" });
    if (parsed.data.role === "dokter" && !parsed.data.poli_id) {
      return {
        ok: false,
        message: "Dokter harus ditempatkan pada satu poli.",
        fieldErrors: { poli_id: "Pilih poli untuk dokter" },
        values: { ...values, password: "" },
      };
    }
    const admin = createAdminClient();
    const created = await admin.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
    });
    if (created.error || !created.data.user) {
      const message = created.error?.message.includes("already")
        ? "Email sudah terdaftar. Gunakan email lain."
        : "Akun belum dapat dibuat. Periksa email dan kata sandi lalu coba lagi.";
      return { ok: false, message, fieldErrors: { email: "Email tidak dapat digunakan" }, values: { ...values, password: "" } };
    }
    const { error } = await admin.from("profiles").insert({
      id: created.data.user.id,
      full_name: parsed.data.full_name,
      email: parsed.data.email,
      role: parsed.data.role,
      poli_id: parsed.data.poli_id,
      str_number: parsed.data.str_number,
      specialization: parsed.data.specialization,
      phone: parsed.data.phone,
    });
    if (error) {
      await admin.auth.admin.deleteUser(created.data.user.id);
      return fail(error, { ...values, password: "" });
    }
    revalidatePath("/admin/pengguna");
    redirect("/admin/pengguna?created=1");
  });
}

export async function updateUser(userId: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["admin"], async ({ profile }) => {
    const values = formValues(formData);
    const parsed = userUpdateSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const isActive = parsed.data.is_active === "on";
    if (userId === profile.id && (!isActive || parsed.data.role !== "admin")) {
      return { ok: false, message: "Anda tidak dapat menonaktifkan atau menurunkan peran akun sendiri.", values };
    }
    if (parsed.data.role === "dokter" && !parsed.data.poli_id) {
      return { ok: false, message: "Dokter harus ditempatkan pada satu poli.", fieldErrors: { poli_id: "Pilih poli untuk dokter" }, values };
    }
    const newPassword = parsed.data.new_password?.trim() ?? "";
    if (newPassword !== "" && newPassword.length < 10) {
      return { ok: false, message: "Kata sandi baru minimal 10 karakter.", fieldErrors: { new_password: "Minimal 10 karakter" }, values };
    }
    const admin = createAdminClient();
    const { error } = await admin
      .from("profiles")
      .update({
        full_name: parsed.data.full_name,
        role: parsed.data.role,
        poli_id: parsed.data.poli_id,
        str_number: parsed.data.str_number,
        specialization: parsed.data.specialization,
        phone: parsed.data.phone,
        is_active: isActive,
      })
      .eq("id", userId);
    if (error) return fail(error, values);
    if (newPassword !== "") {
      const reset = await admin.auth.admin.updateUserById(userId, { password: newPassword });
      if (reset.error) return { ok: false, message: "Data tersimpan, tetapi kata sandi belum berhasil diganti. Coba lagi.", values };
    }
    if (!isActive) await admin.auth.admin.signOut(userId, "global").catch(() => undefined);
    revalidatePath("/admin/pengguna");
    return { ok: true, message: "Data pengguna diperbarui." };
  });
}

export async function saveSchedule(_state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const parsed = scheduleSchema.safeParse(values);
    if (!parsed.success) return zodState(parsed.error, values);
    const { error } = await supabase.from("doctor_schedules").insert(parsed.data);
    if (error) return fail(error, values);
    revalidatePath("/admin/jadwal");
    return { ok: true, message: "Jadwal praktik ditambahkan." };
  });
}

export async function deleteSchedule(scheduleId: string, _formData: FormData): Promise<ActionState> {
  return withAction(["admin"], async ({ supabase }) => {
    const { error } = await supabase.from("doctor_schedules").delete().eq("id", scheduleId);
    if (error) return fail(error);
    revalidatePath("/admin/jadwal");
    return { ok: true, message: "Jadwal dihapus." };
  });
}

function masterRow(entityKey: string, values: Record<string, string>) {
  const entity = findEntity(entityKey);
  if (!entity) return { error: "Data master tidak dikenal." as const };
  const row: Record<string, string | number | boolean | null> = {};
  const fieldErrors: Record<string, string> = {};
  for (const field of entity.fields) {
    const raw = (values[field.name] ?? "").trim();
    if (field.type === "checkbox") {
      row[field.name] = values[field.name] === "on";
      continue;
    }
    if (raw === "") {
      if (field.required) fieldErrors[field.name] = `${field.label} wajib diisi`;
      row[field.name] = null;
      continue;
    }
    if (field.type === "number") {
      const parsed = Number(raw.replace(",", "."));
      if (Number.isNaN(parsed)) fieldErrors[field.name] = `${field.label} harus berupa angka`;
      else row[field.name] = parsed;
    } else {
      row[field.name] = raw;
    }
  }
  return { entity, row, fieldErrors };
}

export async function createMaster(entityKey: string, _state: ActionState, formData: FormData): Promise<ActionState> {
  return withAction(["admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const built = masterRow(entityKey, values);
    if ("error" in built) return { ok: false, message: built.error };
    if (Object.keys(built.fieldErrors).length > 0) {
      return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors: built.fieldErrors, values };
    }
    const { error } = await supabase.from(built.entity.table).insert(built.row);
    if (error) return fail(error, values);
    revalidatePath(`/admin/master/${entityKey}`);
    return { ok: true, message: `${built.entity.title} ditambahkan.` };
  });
}

export async function updateMaster(
  entityKey: string,
  recordId: string,
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return withAction(["admin"], async ({ supabase }) => {
    const values = formValues(formData);
    const built = masterRow(entityKey, values);
    if ("error" in built) return { ok: false, message: built.error };
    if (Object.keys(built.fieldErrors).length > 0) {
      return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors: built.fieldErrors, values };
    }
    const { error } = await supabase.from(built.entity.table).update(built.row).eq(built.entity.idField, recordId);
    if (error) return fail(error, values);
    revalidatePath(`/admin/master/${entityKey}`);
    return { ok: true, message: `${built.entity.title} diperbarui.` };
  });
}
