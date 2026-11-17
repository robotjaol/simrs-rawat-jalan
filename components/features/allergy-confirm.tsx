"use client";

import { CheckboxField, useFormState } from "@/components/form";

export function AllergyConfirm() {
  const state = useFormState();
  const conflict = state.extra?.allergyConflict as string | undefined;
  if (!conflict) return null;
  return (
    <div className="rounded-md border border-bad/30 bg-bad-soft px-4 py-2">
      <CheckboxField name="confirm_allergy" label={`Saya sudah menimbang alergi ${conflict} dan tetap meresepkan obat ini`} />
    </div>
  );
}
