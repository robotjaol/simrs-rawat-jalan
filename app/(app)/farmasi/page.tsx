import Link from "next/link";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatusChip } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { RX_STATUS } from "@/lib/status";
import type { Row } from "@/lib/types";

export const metadata: Metadata = { title: "Resep farmasi" };


export default async function PharmacyPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const params = await searchParams;
  await requireSession(["apoteker", "admin"]);
  const supabase = await createClient();
  const filter = params.status && RX_STATUS[params.status] ? params.status : "aktif";

  let query = supabase
    .from("prescriptions")
    .select("id, rx_no, status, created_at, dispensed_at, patients(full_name, medical_record_no, allergies), profiles!prescriptions_doctor_id_fkey(full_name), prescription_items(id)")
    .order("created_at", { ascending: filter === "aktif" })
    .limit(100);
  if (filter === "aktif") query = query.in("status", ["menunggu", "diproses"]).not("released_at", "is", null);
  else query = query.eq("status", filter);
  const { data } = await query;
  const rows = (data ?? []) as Row[];

  const tabs = [{ key: "aktif", label: "Perlu diproses" }, ...Object.entries(RX_STATUS).map(([key, item]) => ({ key, label: item.label }))];

  return (
    <>
      <PageHeader title="Resep farmasi" description="Resep muncul di sini setelah dokter menyelesaikan pemeriksaan." />
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filter status resep">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={`/farmasi?status=${tab.key}`}
            aria-current={filter === tab.key ? "page" : undefined}
            className={buttonClass(filter === tab.key ? "primary" : "secondary", "sm")}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState title="Tidak ada resep" description="Belum ada resep untuk filter ini." />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Nomor resep</Th>
              <Th>Pasien</Th>
              <Th>Dokter</Th>
              <Th>Jumlah obat</Th>
              <Th>Masuk</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Aksi</span>
              </Th>
            </tr>
          </THead>
          <tbody>
            {rows.map((rx) => (
              <Tr key={rx.id}>
                <Td className="tabular font-medium">{rx.rx_no}</Td>
                <Td>
                  {rx.patients?.full_name}
                  <span className="block text-muted">{rx.patients?.medical_record_no}</span>
                  {rx.patients?.allergies?.length > 0 ? <span className="block text-bad">Alergi: {rx.patients.allergies.join(", ")}</span> : null}
                </Td>
                <Td>{rx.profiles?.full_name}</Td>
                <Td className="tabular">{rx.prescription_items?.length ?? 0}</Td>
                <Td>{formatDateTime(rx.created_at)}</Td>
                <Td>
                  <StatusChip tone={RX_STATUS[rx.status].tone} label={RX_STATUS[rx.status].label} />
                </Td>
                <Td className="text-right">
                  <Link href={`/farmasi/${rx.id}`} className={buttonClass("secondary", "sm")}>
                    Buka resep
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
