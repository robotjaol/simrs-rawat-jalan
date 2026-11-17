import Link from "next/link";
import { ActionForm, CheckboxField, Field, SelectField, SubmitButton, TextAreaField } from "@/components/form";
import { buttonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import type { ActionState } from "@/lib/action-state";
import type { Patient, Payer } from "@/lib/types";

type Props = {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  payers: Payer[];
  patient?: Patient;
  cancelHref: string;
};

export function PatientForm({ action, payers, patient, cancelHref }: Props) {
  return (
    <ActionForm action={action} className="space-y-6">
      <Card>
        <CardHeader title="Identitas pasien" />
        <CardBody className="grid gap-4 md:grid-cols-2">
          <Field name="full_name" label="Nama lengkap" required defaultValue={patient?.full_name} className="md:col-span-2" autoComplete="off" />
          <Field name="nik" label="NIK" defaultValue={patient?.nik} inputMode="numeric" maxLength={16} hint="16 digit sesuai KTP. Kosongkan jika belum tersedia." />
          <SelectField
            name="sex"
            label="Jenis kelamin"
            required
            defaultValue={patient?.sex}
            options={[
              { value: "L", label: "Laki-laki" },
              { value: "P", label: "Perempuan" },
            ]}
          />
          <Field name="birth_place" label="Tempat lahir" defaultValue={patient?.birth_place} />
          <Field name="birth_date" label="Tanggal lahir" type="date" required defaultValue={patient?.birth_date} />
          <SelectField
            name="blood_type"
            label="Golongan darah"
            defaultValue={patient?.blood_type}
            options={["A", "B", "AB", "O"].map((value) => ({ value, label: value }))}
          />
          <SelectField
            name="marital_status"
            label="Status pernikahan"
            defaultValue={patient?.marital_status}
            options={[
              { value: "belum_menikah", label: "Belum menikah" },
              { value: "menikah", label: "Menikah" },
              { value: "cerai", label: "Cerai" },
              { value: "janda_duda", label: "Janda atau duda" },
            ]}
          />
          <Field name="occupation" label="Pekerjaan" defaultValue={patient?.occupation} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Kontak dan alamat" />
        <CardBody className="grid gap-4 md:grid-cols-2">
          <TextAreaField name="address" label="Alamat lengkap" required defaultValue={patient?.address} className="md:col-span-2" />
          <Field name="phone" label="Nomor telepon" type="tel" inputMode="tel" defaultValue={patient?.phone} placeholder="081234567890" />
          <Field name="email" label="Email" type="email" defaultValue={patient?.email} />
          <Field name="emergency_name" label="Nama kontak darurat" defaultValue={patient?.emergency_name} />
          <Field name="emergency_phone" label="Telepon kontak darurat" type="tel" inputMode="tel" defaultValue={patient?.emergency_phone} />
          <Field name="emergency_relation" label="Hubungan dengan pasien" defaultValue={patient?.emergency_relation} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Informasi klinis dan penjamin" />
        <CardBody className="grid gap-4 md:grid-cols-2">
          <TextAreaField
            name="allergies"
            label="Riwayat alergi"
            defaultValue={patient?.allergies?.join(", ")}
            hint="Pisahkan dengan koma, contoh: penisilin, sulfa. Dokter akan diperingatkan saat meresepkan."
            className="md:col-span-2"
            rows={2}
          />
          <SelectField
            name="payer_id"
            label="Penjamin utama"
            defaultValue={patient?.payer_id}
            options={payers.map((payer) => ({ value: payer.id, label: payer.name }))}
            placeholder="Belum ditentukan"
          />
          <Field name="payer_member_no" label="Nomor kartu penjamin" defaultValue={patient?.payer_member_no} hint="Nomor BPJS atau polis asuransi." />
        </CardBody>
      </Card>

      <div className="flex flex-wrap gap-2">
        <SubmitButton>{patient ? "Simpan perubahan" : "Simpan data pasien"}</SubmitButton>
        <Link href={cancelHref} className={buttonClass("secondary")}>
          Batal
        </Link>
      </div>
    </ActionForm>
  );
}

export { CheckboxField };
