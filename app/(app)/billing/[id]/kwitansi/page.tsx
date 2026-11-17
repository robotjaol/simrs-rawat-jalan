import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonClass } from "@/components/ui/button";
import { PrintButton } from "@/components/features/print-button";
import { hospital } from "@/lib/env";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { INVOICE_STATUS, PAYMENT_METHODS } from "@/lib/status";
import type { Row } from "@/lib/types";

export const metadata: Metadata = { title: "Kwitansi pembayaran" };


export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSession(["kasir", "registrasi", "admin"]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("invoices")
    .select("*, patients(full_name, medical_record_no), payers(name), visits(queue_code), invoice_items(*), payments(*, profiles(full_name))")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const inv = data as Row;
  const items = ((inv.invoice_items ?? []) as Row[]).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const payments = ((inv.payments ?? []) as Row[]).sort((a, b) => String(a.paid_at).localeCompare(String(b.paid_at)));
  const remaining = Math.max(0, Number(inv.total_due) - Number(inv.paid_amount));

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <PrintButton />
        <Link href={`/billing/${id}`} className={buttonClass("secondary")}>
          Kembali ke tagihan
        </Link>
      </div>
      <article className="mx-auto max-w-2xl rounded-lg border border-line bg-surface p-8 print:border-0 print:p-0">
        <header className="border-b border-line pb-4 text-center">
          <h1 className="text-xl font-semibold">{hospital.name}</h1>
          {hospital.address ? <p className="text-sm text-muted">{hospital.address}</p> : null}
          <p className="mt-2 font-medium">Kwitansi pembayaran rawat jalan</p>
        </header>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-muted">Nomor tagihan</dt>
            <dd className="tabular font-medium">{inv.invoice_no}</dd>
          </div>
          <div>
            <dt className="text-muted">Status</dt>
            <dd>{INVOICE_STATUS[inv.status].label}</dd>
          </div>
          <div>
            <dt className="text-muted">Pasien</dt>
            <dd>
              {inv.patients?.full_name} ({inv.patients?.medical_record_no})
            </dd>
          </div>
          <div>
            <dt className="text-muted">Penjamin</dt>
            <dd>{inv.payers?.name}</dd>
          </div>
        </dl>

        <table className="mt-5 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="py-2 font-medium">Keterangan</th>
              <th className="py-2 text-right font-medium">Jumlah</th>
              <th className="py-2 text-right font-medium">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-line">
                <td className="py-2">{item.description}</td>
                <td className="tabular py-2 text-right">{item.quantity}</td>
                <td className="tabular py-2 text-right">{formatRupiah(item.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="mt-4 ml-auto w-64 space-y-1 text-sm">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd className="tabular">{formatRupiah(inv.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Diskon</dt>
            <dd className="tabular">-{formatRupiah(Math.min(inv.discount, inv.subtotal))}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Ditanggung penjamin</dt>
            <dd className="tabular">-{formatRupiah(inv.covered_amount)}</dd>
          </div>
          <div className="flex justify-between border-t border-line pt-1 font-semibold">
            <dt>Tagihan pasien</dt>
            <dd className="tabular">{formatRupiah(inv.total_due)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Dibayar</dt>
            <dd className="tabular">{formatRupiah(inv.paid_amount)}</dd>
          </div>
          <div className="flex justify-between font-semibold">
            <dt>Sisa</dt>
            <dd className="tabular">{formatRupiah(remaining)}</dd>
          </div>
        </dl>

        <h2 className="mt-6 mb-2 text-sm font-semibold">Pembayaran diterima</h2>
        <ul className="space-y-1 text-sm">
          {payments.map((payment) => (
            <li key={payment.id} className="flex justify-between gap-3">
              <span>
                {formatDateTime(payment.paid_at)} | {PAYMENT_METHODS[payment.method]}
                {payment.reference_no ? ` | ${payment.reference_no}` : ""} | {payment.profiles?.full_name ?? "-"}
              </span>
              <span className="tabular font-medium">{formatRupiah(payment.amount)}</span>
            </li>
          ))}
        </ul>
      </article>
    </>
  );
}
