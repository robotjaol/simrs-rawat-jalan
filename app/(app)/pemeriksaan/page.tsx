import Link from "next/link";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatusChip } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { formatTime, todayJakarta } from "@/lib/format";
import { VISIT_STATUS } from "@/lib/status";
import type { Row } from "@/lib/types";

export const metadata: Metadata = { title: "Pemeriksaan" };


export default async function ExaminationListPage() {
  const { profile } = await requireSession(["dokter", "perawat", "admin"]);
  const supabase = await createClient();
  let query = supabase
    .from("visits")
    .select("id, queue_code, status, complaint, created_at, patients(full_name, medical_record_no, allergies), polis(name)")
    .eq("visit_date", todayJakarta())
    .in("status", ["menunggu", "dipanggil", "diperiksa", "selesai"])
    .order("queue_number");
  if (profile.role === "dokter") query = query.eq("doctor_id", profile.id);
  const { data } = await query;
  const visits = (data ?? []) as Row[];

  return (
    <>
      <PageHeader
        title="Pemeriksaan hari ini"
        description={profile.role === "dokter" ? "Pasien yang terdaftar pada Anda hari ini." : "Seluruh pasien rawat jalan hari ini."}
      />
      {visits.length === 0 ? (
        <EmptyState title="Belum ada pasien hari ini" description="Pasien yang didaftarkan petugas registrasi akan muncul di sini." />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Antrean</Th>
              <Th>Pasien</Th>
              <Th>Poli</Th>
              <Th>Keluhan</Th>
              <Th>Daftar</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Aksi</span>
              </Th>
            </tr>
          </THead>
          <tbody>
            {visits.map((visit) => (
              <Tr key={visit.id}>
                <Td className="tabular text-base font-semibold">{visit.queue_code}</Td>
                <Td>
                  {visit.patients?.full_name}
                  <span className="block text-muted">{visit.patients?.medical_record_no}</span>
                  {visit.patients?.allergies?.length > 0 ? <span className="block text-bad">Alergi: {visit.patients.allergies.join(", ")}</span> : null}
                </Td>
                <Td>{visit.polis?.name}</Td>
                <Td className="max-w-[240px]">{visit.complaint ?? "-"}</Td>
                <Td className="tabular">{formatTime(visit.created_at)}</Td>
                <Td>
                  <StatusChip tone={VISIT_STATUS[visit.status].tone} label={VISIT_STATUS[visit.status].label} />
                </Td>
                <Td className="text-right">
                  <Link href={`/pemeriksaan/${visit.id}`} className={buttonClass(visit.status === "selesai" ? "secondary" : "primary", "sm")}>
                    {visit.status === "selesai" ? "Lihat pemeriksaan" : "Buka pemeriksaan"}
                  </Link>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
