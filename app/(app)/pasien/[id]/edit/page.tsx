import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { PatientForm } from "@/components/features/patient-form";
import { updatePatient } from "@/app/actions/patients";
import type { Patient, Payer } from "@/lib/types";

export const metadata: Metadata = { title: "Ubah data pasien" };

export default async function EditPatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSession(["registrasi", "admin"]);
  const supabase = await createClient();
  const [{ data: patient }, { data: payers }] = await Promise.all([
    supabase.from("patients").select("*").eq("id", id).maybeSingle(),
    supabase.from("payers").select("*").eq("is_active", true).order("name"),
  ]);
  if (!patient) notFound();
  return (
    <>
      <PageHeader title="Ubah data pasien" description={`${patient.full_name} | ${patient.medical_record_no}`} />
      <PatientForm
        action={updatePatient.bind(null, id)}
        payers={(payers ?? []) as Payer[]}
        patient={patient as Patient}
        cancelHref={`/pasien/${id}`}
      />
    </>
  );
}
