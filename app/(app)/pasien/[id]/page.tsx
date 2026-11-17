import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatusChip } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { ActionForm, ConfirmAction, FileField, SelectField, SubmitButton } from "@/components/form";
import { calcAge, formatDate, formatBytes } from "@/lib/format";
import { VISIT_STATUS } from "@/lib/status";
import { deletePatientDocument, uploadPatientDocument } from "@/app/actions/patients";
import type { Patient, Row } from "@/lib/types";

export const metadata: Metadata = { title: "Profil pasien" };


const DOC_LABEL: Record<string, string> = {
  ktp: "KTP",
  kartu_bpjs: "Kartu BPJS",
  kartu_asuransi: "Kartu asuransi",
  surat_rujukan: "Surat rujukan",
  lainnya: "Lainnya",
};

export default async function PatientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; updated?: string }>;
}) {
  const { id } = await params;
  const flags = await searchParams;
  const { profile } = await requireSession(["registrasi", "admin", "dokter", "perawat"]);
  const supabase = await createClient();

  const { data: patientRow } = await supabase
    .from("patients")
    .select("*, payers(name)")
    .eq("id", id)
    .maybeSingle();
  if (!patientRow) notFound();
  const patient = patientRow as Patient & { payers: { name: string } | null };

  const [{ data: visitRows }, { data: docRows }] = await Promise.all([
    supabase
      .from("visits")
      .select("id, visit_no, visit_date, queue_code, status, complaint, polis(name), profiles!visits_doctor_id_fkey(full_name)")
      .eq("patient_id", id)
      .order("visit_date", { ascending: false })
      .limit(30),
    supabase
      .from("patient_documents")
      .select("id, doc_type, file_name, file_path, size_bytes, created_at")
      .eq("patient_id", id)
      .order("created_at", { ascending: false }),
  ]);
  const visits = (visitRows ?? []) as Row[];
  const docs = (docRows ?? []) as Row[];

  const signed = docs.length
    ? await supabase.storage.from("patient-documents").createSignedUrls(docs.map((doc) => doc.file_path), 300)
    : { data: [] as { signedUrl: string; path: string | null }[] };
  const urlByPath = new Map((signed.data ?? []).map((item) => [item.path, item.signedUrl]));

  const canEdit = profile.role === "registrasi" || profile.role === "admin";
  const canSeeEmr = profile.role !== "registrasi";
  const canSeeDocs = canEdit || profile.role === "dokter" || profile.role === "perawat";

  const info: [string, string][] = [
    ["Nomor rekam medis", patient.medical_record_no],
    ["NIK", patient.nik ?? "-"],
    ["Tempat, tanggal lahir", `${patient.birth_place ?? "-"}, ${formatDate(patient.birth_date)}`],
    ["Usia", calcAge(patient.birth_date)],
    ["Jenis kelamin", patient.sex === "L" ? "Laki-laki" : "Perempuan"],
    ["Golongan darah", patient.blood_type ?? "-"],
    ["Pekerjaan", patient.occupation ?? "-"],
    ["Telepon", patient.phone ?? "-"],
    ["Email", patient.email ?? "-"],
    ["Alamat", patient.address],
    ["Kontak darurat", patient.emergency_name ? `${patient.emergency_name} (${patient.emergency_relation ?? "-"}), ${patient.emergency_phone ?? "-"}` : "-"],
    ["Penjamin utama", patient.payers?.name ? `${patient.payers.name}${patient.payer_member_no ? ` | ${patient.payer_member_no}` : ""}` : "-"],
  ];

  return (
    <>
      <PageHeader
        title={patient.full_name}
        description={`${patient.medical_record_no} | ${calcAge(patient.birth_date)} | ${patient.sex === "L" ? "Laki-laki" : "Perempuan"}`}
        actions={
          canEdit ? (
            <>
              <Link href={`/registrasi/${patient.id}`} className={buttonClass("primary")}>
                Daftarkan kunjungan
              </Link>
              <Link href={`/pasien/${patient.id}/edit`} className={buttonClass("secondary")}>
                Ubah data pasien
              </Link>
            </>
          ) : null
        }
      />
      {flags.created || flags.updated ? (
        <p role="status" className="mb-4 rounded-md border border-ok/30 bg-ok-soft px-4 py-3 text-sm text-ok">
          {flags.created ? "Pasien baru tersimpan." : "Perubahan data pasien tersimpan."}
        </p>
      ) : null}
      {patient.allergies.length > 0 ? (
        <p role="alert" className="mb-4 rounded-md border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad">
          <span className="font-semibold">Riwayat alergi:</span> {patient.allergies.join(", ")}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Data pasien" />
          <CardBody>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {info.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="text-base">{value}</dd>
                </div>
              ))}
            </dl>
          </CardBody>
        </Card>

        {canSeeDocs ? (
          <Card>
            <CardHeader title="Dokumen pasien" description="PDF, PNG, atau JPG, maksimal 5 MB." />
            <CardBody className="space-y-4">
              {canEdit ? (
                <ActionForm action={uploadPatientDocument.bind(null, patient.id)} className="space-y-3">
                  <SelectField
                    name="doc_type"
                    label="Jenis dokumen"
                    required
                    options={Object.entries(DOC_LABEL).map(([value, label]) => ({ value, label }))}
                  />
                  <FileField name="file" label="Berkas" required />
                  <SubmitButton pendingLabel="Mengunggah...">Unggah dokumen</SubmitButton>
                </ActionForm>
              ) : null}
              {docs.length === 0 ? (
                <p className="text-sm text-muted">Belum ada dokumen yang diunggah.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {docs.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <a
                          href={urlByPath.get(doc.file_path) ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="block truncate text-sm font-medium text-accent underline"
                        >
                          {doc.file_name}
                        </a>
                        <span className="text-sm text-muted">
                          {DOC_LABEL[doc.doc_type]} | {formatBytes(doc.size_bytes)}
                        </span>
                      </div>
                      {canEdit ? (
                        <ConfirmAction
                          action={deletePatientDocument.bind(null, patient.id, doc.id)}
                          trigger="Hapus dokumen"
                          title={`Hapus dokumen ${doc.file_name}?`}
                          description="Berkas akan dihapus permanen dari penyimpanan."
                          confirmLabel="Hapus dokumen"
                        />
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        ) : null}
      </div>

      <div className="mt-6">
        <h2 className="mb-3 text-lg font-semibold">Riwayat kunjungan</h2>
        {visits.length === 0 ? (
          <EmptyState title="Belum ada kunjungan" description="Kunjungan akan tercatat di sini setelah pasien didaftarkan ke poli." />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Tanggal</Th>
                <Th>Poli</Th>
                <Th>Dokter</Th>
                <Th>Keluhan</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Aksi</span>
                </Th>
              </tr>
            </THead>
            <tbody>
              {visits.map((visit) => (
                <Tr key={visit.id}>
                  <Td>{formatDate(visit.visit_date)}</Td>
                  <Td>{visit.polis?.name}</Td>
                  <Td>{visit.profiles?.full_name}</Td>
                  <Td className="max-w-[240px] truncate">{visit.complaint ?? "-"}</Td>
                  <Td>
                    <StatusChip tone={VISIT_STATUS[visit.status].tone} label={VISIT_STATUS[visit.status].label} />
                  </Td>
                  <Td className="text-right">
                    {canSeeEmr ? (
                      <Link href={`/pemeriksaan/${visit.id}`} className={buttonClass("secondary", "sm")}>
                        Lihat pemeriksaan
                      </Link>
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
    </>
  );
}
