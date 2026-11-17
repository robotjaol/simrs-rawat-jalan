import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { PatientForm } from "@/components/features/patient-form";
import { createPatient } from "@/app/actions/patients";
import type { Payer } from "@/lib/types";

export const metadata: Metadata = { title: "Tambah pasien baru" };

export default async function NewPatientPage() {
  await requireSession(["registrasi", "admin"]);
  const supabase = await createClient();
  const { data } = await supabase.from("payers").select("*").eq("is_active", true).order("name");
  return (
    <>
      <PageHeader title="Tambah pasien baru" description="Nomor rekam medis dibuat otomatis setelah data disimpan." />
      <PatientForm action={createPatient} payers={(data ?? []) as Payer[]} cancelHref="/pasien" />
    </>
  );
}
