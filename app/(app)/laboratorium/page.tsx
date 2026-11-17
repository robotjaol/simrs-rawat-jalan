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
import { LAB_STATUS } from "@/lib/status";
import type { Row } from "@/lib/types";

export const metadata: Metadata = { title: "Laboratorium" };


export default async function LabPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const params = await searchParams;
  const { profile } = await requireSession(["analis_lab", "dokter", "admin"]);
  const supabase = await createClient();
  const filter = params.status && LAB_STATUS[params.status] ? params.status : "aktif";

  let query = supabase
    .from("lab_orders")
    .select("id, order_no, status, created_at, clinical_note, patients(full_name, medical_record_no), profiles!lab_orders_doctor_id_fkey(full_name), lab_order_items(id)")
    .order("created_at", { ascending: filter === "aktif" })
    .limit(100);
  if (filter === "aktif") query = query.in("status", ["dipesan", "diproses"]);
  else query = query.eq("status", filter);
  if (profile.role === "dokter") query = query.eq("doctor_id", profile.id);
  const { data } = await query;
  const rows = (data ?? []) as Row[];
  const tabs = [{ key: "aktif", label: "Perlu diproses" }, ...Object.entries(LAB_STATUS).map(([key, item]) => ({ key, label: item.label }))];

  return (
    <>
      <PageHeader
        title="Laboratorium"
        description={profile.role === "dokter" ? "Order laboratorium yang Anda kirim beserta hasilnya." : "Isi hasil pemeriksaan, unggah berkas, lalu verifikasi."}
      />
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filter status order">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={`/laboratorium?status=${tab.key}`}
            aria-current={filter === tab.key ? "page" : undefined}
            className={buttonClass(filter === tab.key ? "primary" : "secondary", "sm")}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState title="Tidak ada order laboratorium" description="Belum ada order untuk filter ini." />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Nomor order</Th>
              <Th>Pasien</Th>
              <Th>Dokter pemesan</Th>
              <Th>Jumlah tes</Th>
              <Th>Masuk</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Aksi</span>
              </Th>
            </tr>
          </THead>
          <tbody>
            {rows.map((order) => (
              <Tr key={order.id}>
                <Td className="tabular font-medium">{order.order_no}</Td>
                <Td>
                  {order.patients?.full_name}
                  <span className="block text-muted">{order.patients?.medical_record_no}</span>
                </Td>
                <Td>{order.profiles?.full_name}</Td>
                <Td className="tabular">{order.lab_order_items?.length ?? 0}</Td>
                <Td>{formatDateTime(order.created_at)}</Td>
                <Td>
                  <StatusChip tone={LAB_STATUS[order.status].tone} label={LAB_STATUS[order.status].label} />
                </Td>
                <Td className="text-right">
                  <Link href={`/laboratorium/${order.id}`} className={buttonClass("secondary", "sm")}>
                    {profile.role === "dokter" || order.status === "selesai" || order.status === "batal" ? "Lihat hasil" : "Isi hasil"}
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
