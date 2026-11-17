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
import { calcAge, formatDate } from "@/lib/format";
import { pageNumber, safeSearch } from "@/lib/search";
import type { Patient } from "@/lib/types";

export const metadata: Metadata = { title: "Data pasien" };
const PAGE_SIZE = 20;

export default async function PatientsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const params = await searchParams;
  const { profile } = await requireSession(["registrasi", "admin", "dokter", "perawat"]);
  const supabase = await createClient();
  const q = safeSearch(params.q);
  const page = pageNumber(params.page);

  let query = supabase.from("patients").select("*", { count: "exact" }).eq("is_active", true);
  if (q) {
    query = query.or(`full_name.ilike.%${q}%,medical_record_no.ilike.%${q}%,nik.ilike.%${q}%,phone.ilike.%${q}%`);
  }
  const { data, count } = await query
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const patients = (data ?? []) as Patient[];
  const canEdit = profile.role === "registrasi" || profile.role === "admin";

  return (
    <>
      <PageHeader
        title="Data pasien"
        description="Cari pasien berdasarkan nama, nomor rekam medis, NIK, atau nomor telepon."
        actions={
          canEdit ? (
            <Link href="/pasien/baru" className={buttonClass("primary")}>
              Tambah pasien baru
            </Link>
          ) : null
        }
      />
      <div className="mb-4">
        <SearchBox action="/pasien" value={q} placeholder="Contoh: Siti atau RM-000012" clearHref="/pasien" />
      </div>
      {patients.length === 0 ? (
        <EmptyState
          title={q ? "Pasien tidak ditemukan" : "Belum ada data pasien"}
          description={q ? "Periksa ejaan nama atau coba nomor rekam medis. Jika pasien baru, tambahkan datanya." : "Tambahkan pasien pertama untuk mulai mendaftarkan kunjungan."}
          action={
            canEdit ? (
              <Link href="/pasien/baru" className={buttonClass("primary")}>
                Tambah pasien baru
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <Table>
            <THead>
              <tr>
                <Th>No. RM</Th>
                <Th>Nama</Th>
                <Th>Usia</Th>
                <Th>Telepon</Th>
                <Th>Terdaftar</Th>
                <Th>
                  <span className="sr-only">Aksi</span>
                </Th>
              </tr>
            </THead>
            <tbody>
              {patients.map((patient) => (
                <Tr key={patient.id}>
                  <Td className="tabular font-medium">{patient.medical_record_no}</Td>
                  <Td>
                    {patient.full_name}
                    <span className="block text-muted">{patient.sex === "L" ? "Laki-laki" : "Perempuan"}</span>
                  </Td>
                  <Td>{calcAge(patient.birth_date)}</Td>
                  <Td>{patient.phone ?? "-"}</Td>
                  <Td>{formatDate(patient.created_at)}</Td>
                  <Td className="text-right">
                    <Link href={`/pasien/${patient.id}`} className={buttonClass("secondary", "sm")}>
                      Lihat profil
                    </Link>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/pasien" params={{ q }} />
        </>
      )}
    </>
  );
}
