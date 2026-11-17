import Link from "next/link";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { SearchBox } from "@/components/ui/search-box";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatusChip } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { formatNumber, formatRupiah } from "@/lib/format";
import { pageNumber, safeSearch } from "@/lib/search";
import type { Medicine } from "@/lib/types";

export const metadata: Metadata = { title: "Stok obat" };
const PAGE_SIZE = 25;

export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; low?: string; created?: string }>;
}) {
  const params = await searchParams;
  await requireSession(["apoteker", "admin"]);
  const supabase = await createClient();
  const q = safeSearch(params.q);
  const page = pageNumber(params.page);

  let medicines: Medicine[] = [];
  let total = 0;
  if (params.low === "1") {
    const { data } = await supabase.from("medicines").select("*").eq("is_active", true).order("name");
    const low = ((data ?? []) as Medicine[]).filter((item) => item.stock <= item.min_stock);
    total = low.length;
    medicines = low.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  } else {
    let query = supabase.from("medicines").select("*", { count: "exact" });
    if (q) query = query.or(`name.ilike.%${q}%,code.ilike.%${q}%,generic_name.ilike.%${q}%`);
    const { data, count } = await query.order("name").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    medicines = (data ?? []) as Medicine[];
    total = count ?? 0;
  }

  return (
    <>
      <PageHeader
        title="Stok obat"
        description="Pantau stok, tambah penerimaan obat, dan koreksi stok dengan catatan."
        actions={
          <Link href="/farmasi/stok/baru" className={buttonClass("primary")}>
            Tambah obat baru
          </Link>
        }
      />
      {params.created ? (
        <p role="status" className="mb-4 rounded-md border border-ok/30 bg-ok-soft px-4 py-3 text-sm text-ok">
          Obat baru tersimpan. Tambahkan stok awal dari halaman obat.
        </p>
      ) : null}
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <SearchBox action="/farmasi/stok" value={q} label="Cari obat" placeholder="Nama, kode, atau nama generik" clearHref="/farmasi/stok" />
        <Link href={params.low === "1" ? "/farmasi/stok" : "/farmasi/stok?low=1"} className={buttonClass(params.low === "1" ? "primary" : "secondary")}>
          {params.low === "1" ? "Tampilkan semua obat" : "Tampilkan stok menipis"}
        </Link>
      </div>
      {medicines.length === 0 ? (
        <EmptyState title="Obat tidak ditemukan" description="Ubah kata kunci pencarian atau tambahkan obat baru." />
      ) : (
        <>
          <Table>
            <THead>
              <tr>
                <Th>Kode</Th>
                <Th>Nama obat</Th>
                <Th>Harga</Th>
                <Th>Stok</Th>
                <Th>Minimum</Th>
                <Th>Kondisi</Th>
                <Th>
                  <span className="sr-only">Aksi</span>
                </Th>
              </tr>
            </THead>
            <tbody>
              {medicines.map((item) => (
                <Tr key={item.id}>
                  <Td className="tabular">{item.code}</Td>
                  <Td>
                    {item.name} {item.strength}
                    <span className="block text-muted">{item.form}</span>
                  </Td>
                  <Td className="tabular">{formatRupiah(item.price)}</Td>
                  <Td className="tabular font-medium">
                    {formatNumber(item.stock)} {item.unit}
                  </Td>
                  <Td className="tabular">{formatNumber(item.min_stock)}</Td>
                  <Td>
                    {!item.is_active ? (
                      <StatusChip label="Nonaktif" />
                    ) : item.stock === 0 ? (
                      <StatusChip tone="bad" label="Habis" />
                    ) : item.stock <= item.min_stock ? (
                      <StatusChip tone="warn" label="Menipis" />
                    ) : (
                      <StatusChip tone="ok" label="Aman" />
                    )}
                  </Td>
                  <Td className="text-right">
                    <Link href={`/farmasi/stok/${item.id}`} className={buttonClass("secondary", "sm")}>
                      Kelola stok
                    </Link>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/farmasi/stok" params={{ q, low: params.low }} />
        </>
      )}
    </>
  );
}
