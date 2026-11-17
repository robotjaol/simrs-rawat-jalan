import Link from "next/link";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatusChip } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { formatDate, formatRupiah } from "@/lib/format";
import { pageNumber, safeSearch } from "@/lib/search";
import { INVOICE_STATUS } from "@/lib/status";
import type { Row } from "@/lib/types";

export const metadata: Metadata = { title: "Billing dan pembayaran" };
const PAGE_SIZE = 20;


export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const params = await searchParams;
  await requireSession(["kasir", "registrasi", "admin"]);
  const supabase = await createClient();
  const q = safeSearch(params.q);
  const page = pageNumber(params.page);
  const status = params.status && INVOICE_STATUS[params.status] ? params.status : "";

  let patientIds: string[] | null = null;
  if (q) {
    const { data } = await supabase.from("patients").select("id").or(`full_name.ilike.%${q}%,medical_record_no.ilike.%${q}%`).limit(100);
    patientIds = (data ?? []).map((item: Row) => item.id);
  }

  let rows: Row[] = [];
  let total = 0;
  if (patientIds === null || patientIds.length > 0 || q) {
    let query = supabase
      .from("invoices")
      .select("id, invoice_no, status, subtotal, discount, covered_amount, total_due, paid_amount, created_at, patients(full_name, medical_record_no), visits(queue_code, status)", { count: "exact" });
    if (status) query = query.eq("status", status);
    if (q) {
      const idFilter = patientIds && patientIds.length > 0 ? `,patient_id.in.(${patientIds.join(",")})` : "";
      query = query.or(`invoice_no.ilike.%${q}%${idFilter}`);
    }
    const { data, count } = await query.order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    rows = (data ?? []) as Row[];
    total = count ?? 0;
  }

  const tabs = [{ key: "", label: "Semua" }, ...Object.entries(INVOICE_STATUS).map(([key, item]) => ({ key, label: item.label }))];

  return (
    <>
      <PageHeader title="Billing dan pembayaran" description="Tagihan dibuat otomatis saat pasien didaftarkan dan diperbarui oleh tindakan, obat, dan laboratorium." />
      <form action="/billing" method="get" className="mb-4 flex flex-wrap items-end gap-3">
        {status ? <input type="hidden" name="status" value={status} /> : null}
        <div className="min-w-[240px] flex-1">
          <label htmlFor="q" className="mb-1 block text-sm font-medium">
            Cari tagihan
          </label>
          <input id="q" name="q" defaultValue={q} placeholder="Nomor tagihan, nama, atau nomor RM" className="min-h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-base" />
        </div>
        <button type="submit" className={buttonClass("primary")}>
          Cari data
        </button>
      </form>
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filter status tagihan">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={`/billing?${new URLSearchParams({ ...(tab.key ? { status: tab.key } : {}), ...(q ? { q } : {}) }).toString()}`}
            aria-current={status === tab.key ? "page" : undefined}
            className={buttonClass(status === tab.key ? "primary" : "secondary", "sm")}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState title="Tagihan tidak ditemukan" description="Ubah filter atau kata kunci. Tagihan muncul otomatis setelah kunjungan pasien terdaftar." />
      ) : (
        <>
          <Table>
            <THead>
              <tr>
                <Th>Nomor tagihan</Th>
                <Th>Pasien</Th>
                <Th>Tanggal</Th>
                <Th>Total</Th>
                <Th>Ditanggung</Th>
                <Th>Dibayar</Th>
                <Th>Sisa</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Aksi</span>
                </Th>
              </tr>
            </THead>
            <tbody>
              {rows.map((inv) => (
                <Tr key={inv.id}>
                  <Td className="tabular font-medium">{inv.invoice_no}</Td>
                  <Td>
                    {inv.patients?.full_name}
                    <span className="block text-muted">{inv.patients?.medical_record_no}</span>
                  </Td>
                  <Td>{formatDate(inv.created_at)}</Td>
                  <Td className="tabular">{formatRupiah(inv.subtotal)}</Td>
                  <Td className="tabular">{formatRupiah(inv.covered_amount)}</Td>
                  <Td className="tabular">{formatRupiah(inv.paid_amount)}</Td>
                  <Td className="tabular font-medium">{formatRupiah(Math.max(0, Number(inv.total_due) - Number(inv.paid_amount)))}</Td>
                  <Td>
                    <StatusChip tone={INVOICE_STATUS[inv.status].tone} label={INVOICE_STATUS[inv.status].label} />
                  </Td>
                  <Td className="text-right">
                    <Link href={`/billing/${inv.id}`} className={buttonClass("secondary", "sm")}>
                      Buka tagihan
                    </Link>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/billing" params={{ q, status }} />
        </>
      )}
    </>
  );
}
