import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { VisitForm, type DoctorOption } from "@/components/features/visit-form";
import { calcAge, dayOfWeekJakarta, todayJakarta } from "@/lib/format";
import type { Patient, Payer, Poli, Row } from "@/lib/types";

export const metadata: Metadata = { title: "Daftarkan kunjungan" };


export default async function RegisterVisitPage({ params }: { params: Promise<{ patientId: string }> }) {
  const { patientId } = await params;
  await requireSession(["registrasi", "admin"]);
  const supabase = await createClient();
  const today = todayJakarta();
  const dow = dayOfWeekJakarta();

  const [{ data: patient }, { data: polis }, { data: payers }, { data: doctorRows }, { data: schedules }, { data: todays }] =
    await Promise.all([
      supabase.from("patients").select("*").eq("id", patientId).eq("is_active", true).maybeSingle(),
      supabase.from("polis").select("*").eq("is_active", true).order("name"),
      supabase.from("payers").select("*").eq("is_active", true).order("name"),
      supabase.from("profiles").select("id, full_name, poli_id, specialization").eq("role", "dokter").eq("is_active", true).order("full_name"),
      supabase.from("doctor_schedules").select("doctor_id, day_of_week, start_time, end_time, quota"),
      supabase.from("visits").select("doctor_id").eq("visit_date", today).not("status", "in", "(batal,tidak_hadir)"),
    ]);
  if (!patient) notFound();

  const used = new Map<string, number>();
  ((todays ?? []) as Row[]).forEach((visit) => used.set(visit.doctor_id, (used.get(visit.doctor_id) ?? 0) + 1));

  const doctors: DoctorOption[] = ((doctorRows ?? []) as Row[])
    .filter((doctor) => doctor.poli_id)
    .map((doctor) => {
      const all = ((schedules ?? []) as Row[]).filter((item) => item.doctor_id === doctor.id);
      const todaySlots = all.filter((item) => item.day_of_week === dow);
      const quota = todaySlots.reduce((sum, item) => sum + item.quota, 0);
      const count = used.get(doctor.id) ?? 0;
      let available = true;
      let note = "tanpa batas kuota";
      if (all.length > 0) {
        if (todaySlots.length === 0) {
          available = false;
          note = "tidak praktik hari ini";
        } else if (count >= quota) {
          available = false;
          note = "kuota penuh";
        } else {
          note = `sisa kuota ${quota - count}`;
        }
      }
      return {
        id: doctor.id,
        name: doctor.full_name,
        poliId: doctor.poli_id,
        specialization: doctor.specialization,
        available,
        note,
      };
    })
    .filter((doctor) => doctor.available);

  const p = patient as Patient;
  return (
    <>
      <PageHeader title="Daftarkan kunjungan" description={`${p.full_name} | ${p.medical_record_no} | ${calcAge(p.birth_date)}`} />
      {p.allergies.length > 0 ? (
        <p role="alert" className="mb-4 rounded-md border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad">
          <span className="font-semibold">Riwayat alergi:</span> {p.allergies.join(", ")}
        </p>
      ) : null}
      <Card className="max-w-2xl">
        <CardHeader title="Data kunjungan" description="Nomor antrean dibuat otomatis per poli untuk hari ini." />
        <CardBody>
          <VisitForm
            patientId={p.id}
            defaultPayerId={p.payer_id}
            defaultMemberNo={p.payer_member_no}
            polis={((polis ?? []) as Poli[]).map((item) => ({ id: item.id, name: item.name, fee: Number(item.consultation_fee) }))}
            doctors={doctors}
            payers={((payers ?? []) as Payer[]).map((item) => ({
              id: item.id,
              name: item.name,
              coverage: Number(item.coverage_percent),
              requiresMember: item.requires_member_no,
            }))}
          />
        </CardBody>
      </Card>
    </>
  );
}
