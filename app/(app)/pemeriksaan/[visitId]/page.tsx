import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { ActionButton, ConfirmAction } from "@/components/form";
import {
  DiagnosisSection,
  LabSection,
  PrescriptionSection,
  ProcedureSection,
  SoapSection,
  VitalsSection,
} from "@/components/features/emr-sections";
import { calcAge, formatDate, formatDateTime } from "@/lib/format";
import { VISIT_STATUS } from "@/lib/status";
import { finalizeEncounter, openEncounter } from "@/app/actions/encounters";
import { callVisit, startExam } from "@/app/actions/visits";
import type { Encounter, Patient, Row } from "@/lib/types";

export const metadata: Metadata = { title: "Pemeriksaan pasien" };


export default async function ExaminationPage({ params }: { params: Promise<{ visitId: string }> }) {
  const { visitId } = await params;
  const { profile } = await requireSession(["dokter", "perawat", "admin"]);
  const supabase = await createClient();

  const { data: visitRow } = await supabase
    .from("visits")
    .select("*, patients(*), polis(name), payers(name), profiles!visits_doctor_id_fkey(full_name, specialization)")
    .eq("id", visitId)
    .maybeSingle();
  if (!visitRow) notFound();
  const visit = visitRow as Row;
  const patient = visit.patients as Patient;

  const { data: encounterRow } = await supabase.from("encounters").select("*").eq("visit_id", visitId).maybeSingle();
  const encounter = encounterRow as Encounter | null;

  let diagnoses: Row[] = [];
  let procedures: Row[] = [];
  let prescription: Row | null = null;
  let labOrders: Row[] = [];
  if (encounter) {
    const [d, p, r, l] = await Promise.all([
      supabase.from("encounter_diagnoses").select("*, icd10_codes(name)").eq("encounter_id", encounter.id).order("is_primary", { ascending: false }).order("created_at"),
      supabase.from("encounter_procedures").select("*, services(name)").eq("encounter_id", encounter.id).order("created_at"),
      supabase.from("prescriptions").select("*, prescription_items(*, medicines(name, strength, unit, stock))").eq("encounter_id", encounter.id).maybeSingle(),
      supabase.from("lab_orders").select("*, lab_order_items(*, lab_tests(name))").eq("encounter_id", encounter.id).order("created_at"),
    ]);
    diagnoses = (d.data ?? []) as Row[];
    procedures = (p.data ?? []) as Row[];
    prescription = (r.data ?? null) as Row | null;
    labOrders = (l.data ?? []) as Row[];
  }

  const isDoctor = profile.role === "dokter" || profile.role === "admin";
  const isOwnDoctor = profile.role === "admin" || profile.id === visit.doctor_id;
  const draft = encounter?.status === "draft";
  const vitalsEditable = Boolean(draft && visit.status !== "selesai");
  const clinicalEditable = Boolean(draft && isDoctor && isOwnDoctor && visit.status === "diperiksa");

  const [{ data: icd }, { data: services }, { data: medicines }, { data: tests }, { data: history }] = await Promise.all([
    clinicalEditable ? supabase.from("icd10_codes").select("code, name").eq("is_active", true).order("code") : Promise.resolve({ data: [] }),
    clinicalEditable ? supabase.from("services").select("id, name, price").eq("is_active", true).order("name") : Promise.resolve({ data: [] }),
    clinicalEditable ? supabase.from("medicines").select("id, name, strength, stock").eq("is_active", true).order("name") : Promise.resolve({ data: [] }),
    clinicalEditable ? supabase.from("lab_tests").select("id, name, category, price").eq("is_active", true).order("name") : Promise.resolve({ data: [] }),
    supabase
      .from("encounters")
      .select("id, finalized_at, assessment, plan, visits(id, visit_date, polis(name)), encounter_diagnoses(icd10_code, is_primary, icd10_codes(name))")
      .eq("patient_id", patient.id)
      .eq("status", "final")
      .neq("visit_id", visitId)
      .order("finalized_at", { ascending: false })
      .limit(5),
  ]);

  const status = VISIT_STATUS[visit.status];
  const canOpenSheet = !encounter && visit.status === "dipanggil";
  const canStart = isDoctor && isOwnDoctor && visit.status === "dipanggil" && Boolean(encounter?.vitals_recorded_at);
  const canFinalize = clinicalEditable;

  return (
    <>
      <PageHeader
        title={patient.full_name}
        description={`${visit.queue_code} | ${patient.medical_record_no} | ${calcAge(patient.birth_date)} | ${patient.sex === "L" ? "Laki-laki" : "Perempuan"} | ${visit.polis?.name}`}
        actions={
          <>
            <StatusChip tone={status.tone} label={status.label} />
            <Link href="/antrean" className={buttonClass("secondary")}>
              Kembali ke antrean
            </Link>
          </>
        }
      />

      {patient.allergies.length > 0 ? (
        <p role="alert" className="mb-4 rounded-md border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad">
          <span className="font-semibold">Riwayat alergi:</span> {patient.allergies.join(", ")}
        </p>
      ) : null}

      <Card className="mb-6">
        <CardBody className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-sm text-muted">Dokter</p>
            <p>{visit.profiles?.full_name}</p>
          </div>
          <div>
            <p className="text-sm text-muted">Penjamin</p>
            <p>{visit.payers?.name}</p>
          </div>
          <div>
            <p className="text-sm text-muted">Jenis kunjungan</p>
            <p>{visit.visit_type === "baru" ? "Pasien baru" : "Pasien lama"}</p>
          </div>
          <div>
            <p className="text-sm text-muted">Keluhan saat mendaftar</p>
            <p>{visit.complaint ?? "-"}</p>
          </div>
        </CardBody>
      </Card>

      {visit.status === "menunggu" ? (
        <Card>
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">Pasien belum dipanggil. Panggil pasien terlebih dahulu agar lembar pemeriksaan dapat dibuka.</p>
            <ActionButton action={callVisit.bind(null, visitId)} variant="primary" successMessage={`Nomor ${visit.queue_code} dipanggil.`}>
              Panggil pasien
            </ActionButton>
          </CardBody>
        </Card>
      ) : null}

      {canOpenSheet ? (
        <Card>
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">Pasien sudah dipanggil. Buka lembar pemeriksaan untuk mencatat tanda vital.</p>
            <ActionButton action={openEncounter.bind(null, visitId)} variant="primary" pendingLabel="Membuka...">
              Buka lembar pemeriksaan
            </ActionButton>
          </CardBody>
        </Card>
      ) : null}

      {(visit.status === "batal" || visit.status === "tidak_hadir") && !encounter ? (
        <Card>
          <CardBody>
            <p className="text-sm">
              Kunjungan ini {visit.status === "batal" ? "dibatalkan" : "ditandai tidak hadir"}
              {visit.cancel_reason ? `: ${visit.cancel_reason}` : "."}
            </p>
          </CardBody>
        </Card>
      ) : null}

      {encounter ? (
        <div className="space-y-6">
          {canStart || canFinalize ? (
            <Card>
              <CardBody className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm">
                  {canStart
                    ? "Tanda vital sudah tercatat. Mulai pemeriksaan untuk mengisi SOAP, diagnosis, tindakan, resep, dan order laboratorium."
                    : "Setelah semua isian lengkap, selesaikan pemeriksaan. Rekam medis akan dikunci, resep dikirim ke farmasi, dan tagihan ke kasir."}
                </p>
                {canStart ? (
                  <ActionButton action={startExam.bind(null, visitId)} variant="primary" size="md" pendingLabel="Memulai...">
                    Mulai pemeriksaan
                  </ActionButton>
                ) : (
                  <ConfirmAction
                    action={finalizeEncounter.bind(null, encounter.id, visitId)}
                    trigger="Selesaikan pemeriksaan"
                    triggerVariant="primary"
                    triggerSize="md"
                    title={`Selesaikan pemeriksaan ${patient.full_name}?`}
                    description="Rekam medis akan dikunci dan tidak dapat diubah lagi. Resep dikirim ke farmasi dan tagihan ke kasir."
                    confirmLabel="Selesaikan pemeriksaan"
                    variant="primary"
                  />
                )}
              </CardBody>
            </Card>
          ) : null}

          {encounter.status === "final" ? (
            <p role="status" className="rounded-md border border-ok/30 bg-ok-soft px-4 py-3 text-sm text-ok">
              Pemeriksaan selesai dan rekam medis dikunci pada {formatDateTime(encounter.finalized_at)}.
            </p>
          ) : null}

          <VitalsSection encounter={encounter} visitId={visitId} editable={vitalsEditable} />
          <SoapSection encounter={encounter} visitId={visitId} editable={clinicalEditable} />
          <DiagnosisSection encounter={encounter} visitId={visitId} editable={clinicalEditable} diagnoses={diagnoses} icd={(icd ?? []) as Row[]} />
          <ProcedureSection encounter={encounter} visitId={visitId} editable={clinicalEditable} procedures={procedures} services={(services ?? []) as Row[]} />
          <PrescriptionSection
            encounter={encounter}
            visitId={visitId}
            patientId={patient.id}
            editable={clinicalEditable}
            prescription={prescription}
            medicines={(medicines ?? []) as Row[]}
          />
          <LabSection encounter={encounter} visitId={visitId} editable={clinicalEditable} orders={labOrders} tests={(tests ?? []) as Row[]} />
        </div>
      ) : null}

      <div className="mt-6">
        <Card>
          <CardHeader title="Riwayat pemeriksaan sebelumnya" description="Lima pemeriksaan terakhir yang sudah diselesaikan." />
          <CardBody>
            {((history ?? []) as Row[]).length === 0 ? (
              <p className="text-sm text-muted">Belum ada riwayat pemeriksaan sebelumnya.</p>
            ) : (
              <ul className="divide-y divide-line">
                {((history ?? []) as Row[]).map((item) => (
                  <li key={item.id} className="py-3">
                    <p className="font-medium">
                      {formatDate(item.visits?.visit_date)} | {item.visits?.polis?.name}
                    </p>
                    <p className="text-sm">
                      {(item.encounter_diagnoses ?? [])
                        .map((d: Row) => `${d.icd10_code} ${d.icd10_codes?.name}${d.is_primary ? " (utama)" : ""}`)
                        .join("; ") || "Tanpa diagnosis"}
                    </p>
                    <p className="text-sm text-muted">Asesmen: {item.assessment ?? "-"}</p>
                    {item.plan ? <p className="text-sm text-muted">Rencana: {item.plan}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
