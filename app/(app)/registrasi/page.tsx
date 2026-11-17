import Link from "next/link";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { SearchBox } from "@/components/ui/search-box";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { calcAge } from "@/lib/format";
import { safeSearch } from "@/lib/search";
import type { Patient } from "@/lib/types";

export const metadata: Metadata = { title: "Registrasi kunjungan" };

export default async function RegistrationPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const params = await searchParams;
  await requireSession(["registrasi", "admin"]);
  const supabase = await createClient();
  const q = safeSearch(params.q);

  let patients: Patient[] = [];
  if (q) {
    const { data } = await supabase
      .from("patients")
      .select("*")
      .eq("is_active", true)
      .or(`full_name.ilike.%${q}%,medical_record_no.ilike.%${q}%,nik.ilike.%${q}%,phone.ilike.%${q}%`)
      .order("full_name")
      .limit(15);
    patients = (data ?? []) as Patient[];
  }

  return (
    <>
      <PageHeader
        title="Registrasi kunjungan"
        description="Cari pasien terlebih dahulu. Jika belum pernah berobat, tambahkan sebagai pasien baru."
        actions={
          <Link href="/pasien/baru" className={buttonClass("secondary")}>
            Tambah pasien baru
          </Link>
        }
      />
      <div className="mb-4">
        <SearchBox action="/registrasi" value={q} label="Cari pasien" placeholder="Nama, nomor RM, NIK, atau telepon" clearHref="/registrasi" />
      </div>
      {!q ? (
        <EmptyState title="Mulai dengan mencari pasien" description="Ketik nama, nomor rekam medis, NIK, atau nomor telepon pada kolom di atas." />
      ) : patients.length === 0 ? (
        <EmptyState
          title="Pasien tidak ditemukan"
          description="Periksa ejaan atau coba nomor rekam medis. Jika pasien baru, tambahkan datanya lebih dulu."
          action={
            <Link href="/pasien/baru" className={buttonClass("primary")}>
              Tambah pasien baru
            </Link>
          }
        />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>No. RM</Th>
              <Th>Nama</Th>
              <Th>Usia</Th>
              <Th>Telepon</Th>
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
                  {patient.allergies.length > 0 ? <span className="block text-bad">Alergi: {patient.allergies.join(", ")}</span> : null}
                </Td>
                <Td>{calcAge(patient.birth_date)}</Td>
                <Td>{patient.phone ?? "-"}</Td>
                <Td className="text-right">
                  <Link href={`/registrasi/${patient.id}`} className={buttonClass("primary", "sm")}>
                    Daftarkan kunjungan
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
