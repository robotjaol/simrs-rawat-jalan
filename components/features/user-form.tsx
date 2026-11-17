import Link from "next/link";
import { ActionForm, CheckboxField, Field, SelectField, SubmitButton } from "@/components/form";
import { buttonClass } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";
import { ROLES, ROLE_LABEL } from "@/lib/rbac";
import type { Poli, Profile } from "@/lib/types";

export function UserForm({
  action,
  polis,
  user,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  polis: Poli[];
  user?: Profile;
}) {
  const roleOptions = ROLES.map((role) => ({ value: role, label: ROLE_LABEL[role] }));
  const poliOptions = polis.map((poli) => ({ value: poli.id, label: poli.name }));
  return (
    <ActionForm action={action} className="grid gap-4 md:grid-cols-2">
      <Field name="full_name" label="Nama lengkap" required defaultValue={user?.full_name} autoComplete="off" />
      {user ? (
        <Field name="email_view" label="Email" defaultValue={user.email} readOnly hint="Email tidak dapat diubah." />
      ) : (
        <Field name="email" label="Email" type="email" required inputMode="email" autoComplete="off" hint="Dipakai untuk masuk." />
      )}
      <SelectField name="role" label="Peran" required options={roleOptions} defaultValue={user?.role} />
      <SelectField
        name="poli_id"
        label="Poli penempatan"
        options={poliOptions}
        defaultValue={user?.poli_id}
        placeholder="Tanpa poli"
        hint="Wajib untuk dokter."
      />
      <Field name="str_number" label="Nomor STR" defaultValue={user?.str_number} hint="Untuk dokter dan tenaga kesehatan." />
      <Field name="specialization" label="Spesialisasi" defaultValue={user?.specialization} />
      <Field name="phone" label="Telepon" inputMode="tel" defaultValue={user?.phone} />
      {user ? (
        <Field
          name="new_password"
          label="Kata sandi baru"
          type="password"
          autoComplete="new-password"
          hint="Kosongkan bila tidak diganti. Minimal 10 karakter."
        />
      ) : (
        <Field name="password" label="Kata sandi awal" type="password" required autoComplete="new-password" hint="Minimal 10 karakter." />
      )}
      {user ? <CheckboxField name="is_active" label="Akun aktif dan boleh masuk" defaultChecked={user.is_active} className="md:col-span-2" /> : null}
      <div className="flex flex-wrap gap-2 md:col-span-2">
        <SubmitButton>{user ? "Simpan perubahan" : "Buat akun"}</SubmitButton>
        <Link href="/admin/pengguna" className={buttonClass("secondary")}>
          Batal
        </Link>
      </div>
    </ActionForm>
  );
}
