import Link from "next/link";
import { ActionForm, CheckboxField, Field, SubmitButton } from "@/components/form";
import { buttonClass } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";
import type { Medicine } from "@/lib/types";

export function MedicineForm({
  action,
  medicine,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  medicine?: Medicine;
}) {
  return (
    <ActionForm action={action} className="grid gap-4 md:grid-cols-2">
      <Field name="code" label="Kode obat" required defaultValue={medicine?.code} hint="Contoh OBT-036" />
      <Field name="name" label="Nama obat" required defaultValue={medicine?.name} />
      <Field name="generic_name" label="Nama generik" defaultValue={medicine?.generic_name} hint="Dipakai untuk peringatan alergi." />
      <Field name="form" label="Bentuk sediaan" required defaultValue={medicine?.form ?? "tablet"} />
      <Field name="strength" label="Kekuatan" defaultValue={medicine?.strength} placeholder="500 mg" />
      <Field name="unit" label="Satuan" required defaultValue={medicine?.unit ?? "tablet"} />
      <Field name="price" label="Harga per satuan (Rp)" required inputMode="numeric" defaultValue={medicine?.price} />
      <Field name="min_stock" label="Stok minimum" required inputMode="numeric" defaultValue={medicine?.min_stock ?? 10} hint="Peringatan stok menipis muncul di bawah angka ini." />
      {medicine ? <CheckboxField name="is_active" label="Obat aktif dan dapat diresepkan" defaultChecked={medicine.is_active} className="md:col-span-2" /> : null}
      <div className="flex flex-wrap gap-2 md:col-span-2">
        <SubmitButton>{medicine ? "Simpan perubahan" : "Simpan obat"}</SubmitButton>
        <Link href="/farmasi/stok" className={buttonClass("secondary")}>
          Batal
        </Link>
      </div>
    </ActionForm>
  );
}
