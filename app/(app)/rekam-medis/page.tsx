import Link from "next/link";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { SearchBox } from "@/components/ui/search-box";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { pageNumber, safeSearch } from "@/lib/search";
import type { Row } from "@/lib/types";

export const metadata: Metadata = { title: "Rekam medis" };
const PAGE_SIZE = 20;


export default async function MedicalRecordsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const params = await searchParams;
  await requireSession(["dokter", "perawat", "admin"]);
  const supabase = await createClient();
  const q = safeSearch(params.q);
  const page = pageNumber(params.page);

  let patientIds: string[] | null = null;
  if (q) {
    const { data } = await supabase
      .from("patients")
      .select("id")
      .or(`full_name.ilike.%${q}%,medical_record_no.ilike.%${q}%,nik.ilike.%${q}%`)
      .limit(100);
    patientIds = (data ?? []).map((item: Row) => item.id);
  }

  let rows: Row[] = [];
  let total = 0;
  if (patientIds === null || patientIds.length > 0) {
    let query = supabase
      .from("encounters")
      .select(
        "id, finalized_at, assessment, visit_id, patients(full_name, medical_record_no), visits(visit_date, queue_code, polis(name)), profiles!encounters_doctor_id_fkey(full_name), encounter_diagnoses(icd10_code, is_primary)",
        { count: "exact" },
      )
      .eq("status", "final");
    if (patientIds) query = query.in("patient_id", patientIds);
    const { data, count } = await query
      .order("finalized_at", { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    rows = (data ?? []) as Row[];
    total = count ?? 0;
  }

  return (
    <>
      <PageHeader title="Rekam medis" description="Seluruh pemeriksaan yang sudah diselesaikan dan dikunci." />
      <div className="mb-4">
        <SearchBox action="/rekam-medis" value={q} label="Cari pasien" placeholder="Nama, nomor RM, atau NIK" clearHref="/rekam-medis" />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title={q ? "Rekam medis tidak ditemukan" : "Belum ada rekam medis final"}
          description={q ? "Periksa ejaan nama atau nomor rekam medis." : "Rekam medis muncul di sini setelah dokter menyelesaikan pemeriksaan."}
        />
      ) : (
        <>
          <Table>
            <THead>
              <tr>
                <Th>Tanggal</Th>
                <Th>Pasien</Th>
                <Th>Poli dan dokter</Th>
                <Th>Diagnosis</Th>
                <Th>
                  <span className="sr-only">Aksi</span>
                </Th>
              </tr>
            </THead>
            <tbody>
              {rows.map((row) => {
                const primary = (row.encounter_diagnoses ?? []).find((d: Row) => d.is_primary);
                return (
                  <Tr key={row.id}>
                    <Td>{formatDate(row.visits?.visit_date)}</Td>
                    <Td>
                      {row.patients?.full_name}
                      <span className="block text-muted">{row.patients?.medical_record_no}</span>
                    </Td>
                    <Td>
                      {row.visits?.polis?.name}
                      <span className="block text-muted">{row.profiles?.full_name}</span>
                    </Td>
                    <Td>{primary?.icd10_code ?? "-"}</Td>
                    <Td className="text-right">
                      <Link href={`/pemeriksaan/${row.visit_id}`} className={buttonClass("secondary", "sm")}>
                        Buka rekam medis
                      </Link>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/rekam-medis" params={{ q }} />
        </>
      )}
    </>
  );
}
