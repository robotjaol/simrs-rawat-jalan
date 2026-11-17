import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatusChip } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { ActionForm, Field, SelectField, SubmitButton, TextAreaField } from "@/components/form";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { INVOICE_STATUS, PAYMENT_METHODS } from "@/lib/status";
import { saveDiscount, savePayment } from "@/app/actions/billing";
import type { Row } from "@/lib/types";

export const metadata: Metadata = { title: "Detail tagihan" };


const TYPE_LABEL: Record<string, string> = {
  konsultasi: "Konsultasi",
  tindakan: "Tindakan",
  obat: "Obat",
  laboratorium: "Laboratorium",
  lainnya: "Lainnya",
};

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile } = await requireSession(["kasir", "registrasi", "admin"]);
  const supabase = await createClient();

  const { data } = await supabase
    .from("invoices")
    .select("*, patients(full_name, medical_record_no), payers(name), visits(queue_code, status, visit_no), invoice_items(*), payments(*, profiles(full_name))")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const inv = data as Row;
  const { data: blockerData } = await supabase.rpc("invoice_blockers", { p_invoice_id: id });
  const blockers = (blockerData ?? {}) as { visit_status?: string; pending_prescriptions?: number; pending_lab_orders?: number };

  const items = ((inv.invoice_items ?? []) as Row[]).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const payments = ((inv.payments ?? []) as Row[]).sort((a, b) => String(a.paid_at).localeCompare(String(b.paid_at)));
  const status = INVOICE_STATUS[inv.status];
  const remaining = Math.max(0, Number(inv.total_due) - Number(inv.paid_amount));
  const canPay = profile.role === "kasir" || profile.role === "admin";

  const blockMessages: string[] = [];
  if (blockers.visit_status && blockers.visit_status !== "selesai" && inv.status !== "batal") {
    blockMessages.push("Pemeriksaan pasien belum selesai.");
  }
  if ((blockers.pending_prescriptions ?? 0) > 0) blockMessages.push("Resep obat belum diserahkan apoteker.");
  if ((blockers.pending_lab_orders ?? 0) > 0) blockMessages.push("Hasil laboratorium belum diverifikasi.");
  const payable = canPay && inv.status !== "lunas" && inv.status !== "batal" && blockMessages.length === 0 && remaining > 0;

  const summary: [string, number, boolean?][] = [
    ["Subtotal", Number(inv.subtotal)],
    ["Diskon", -Number(Math.min(inv.discount, inv.subtotal))],
    [`Ditanggung ${inv.payers?.name} (${inv.coverage_percent}%)`, -Number(inv.covered_amount)],
    ["Tagihan pasien", Number(inv.total_due), true],
    ["Sudah dibayar", Number(inv.paid_amount)],
    ["Sisa pembayaran", remaining, true],
  ];

  return (
    <>
      <PageHeader
        title={`Tagihan ${inv.invoice_no}`}
        description={`${inv.patients?.full_name} | ${inv.patients?.medical_record_no} | antrean ${inv.visits?.queue_code} | ${inv.payers?.name}`}
        actions={
          <>
            <StatusChip tone={status.tone} label={status.label} />
            {payments.length > 0 ? (
              <Link href={`/billing/${inv.id}/kwitansi`} className={buttonClass("secondary")}>
                Lihat kwitansi
              </Link>
            ) : null}
            <Link href="/billing" className={buttonClass("secondary")}>
              Kembali ke daftar tagihan
            </Link>
          </>
        }
      />

      {blockMessages.length > 0 && inv.status !== "lunas" && inv.status !== "batal" ? (
        <div role="alert" className="mb-4 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
          <p className="font-semibold">Tagihan belum dapat dibayar</p>
          <ul className="mt-1 list-disc pl-5">
            {blockMessages.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Rincian tagihan" />
            <CardBody className="p-0">
              <Table className="rounded-none border-0 shadow-none">
                <THead>
                  <tr>
                    <Th>Jenis</Th>
                    <Th>Keterangan</Th>
                    <Th>Jumlah</Th>
                    <Th>Harga</Th>
                    <Th>Subtotal</Th>
                  </tr>
                </THead>
                <tbody>
                  {items.map((item) => (
                    <Tr key={item.id}>
                      <Td>{TYPE_LABEL[item.item_type]}</Td>
                      <Td>{item.description}</Td>
                      <Td className="tabular">{item.quantity}</Td>
                      <Td className="tabular">{formatRupiah(item.unit_price)}</Td>
                      <Td className="tabular">{formatRupiah(item.amount)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Riwayat pembayaran" />
            <CardBody className="p-0">
              {payments.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted">Belum ada pembayaran.</p>
              ) : (
                <Table className="rounded-none border-0 shadow-none">
                  <THead>
                    <tr>
                      <Th>Nomor</Th>
                      <Th>Waktu</Th>
                      <Th>Metode</Th>
                      <Th>Referensi</Th>
                      <Th>Jumlah</Th>
                      <Th>Kasir</Th>
                    </tr>
                  </THead>
                  <tbody>
                    {payments.map((payment) => (
                      <Tr key={payment.id}>
                        <Td className="tabular">{payment.payment_no}</Td>
                        <Td>{formatDateTime(payment.paid_at)}</Td>
                        <Td>{PAYMENT_METHODS[payment.method]}</Td>
                        <Td>{payment.reference_no ?? "-"}</Td>
                        <Td className="tabular font-medium">{formatRupiah(payment.amount)}</Td>
                        <Td>{payment.profiles?.full_name ?? "-"}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Ringkasan" />
            <CardBody>
              <dl className="space-y-2">
                {summary.map(([label, value, strong]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className={strong ? "font-medium" : "text-muted"}>{label}</dt>
                    <dd className={`tabular ${strong ? "font-semibold" : ""}`}>{formatRupiah(value)}</dd>
                  </div>
                ))}
              </dl>
              {inv.discount_reason ? <p className="mt-3 text-sm text-muted">Alasan diskon: {inv.discount_reason}</p> : null}
            </CardBody>
          </Card>

          {payable ? (
            <Card>
              <CardHeader title="Terima pembayaran" />
              <CardBody>
                <ActionForm action={savePayment.bind(null, inv.id)} className="space-y-4">
                  <Field name="amount" label="Jumlah dibayar (Rp)" required inputMode="numeric" defaultValue={remaining} hint={`Sisa tagihan ${formatRupiah(remaining)}. Boleh dibayar sebagian.`} />
                  <SelectField
                    name="method"
                    label="Metode pembayaran"
                    required
                    defaultValue="tunai"
                    options={Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value, label }))}
                  />
                  <Field name="reference" label="Nomor referensi" hint="Wajib untuk selain tunai: nomor transfer, approval kartu, atau ID QRIS." />
                  <Field name="note" label="Catatan" />
                  <SubmitButton>Catat pembayaran</SubmitButton>
                </ActionForm>
              </CardBody>
            </Card>
          ) : null}

          {canPay && inv.status !== "lunas" && inv.status !== "batal" && Number(inv.subtotal) > 0 ? (
            <Card>
              <CardHeader title="Diskon" description="Wajib disertai alasan." />
              <CardBody>
                <ActionForm action={saveDiscount.bind(null, inv.id)} className="space-y-4">
                  <Field name="discount" label="Nominal diskon (Rp)" required inputMode="numeric" defaultValue={Number(inv.discount)} />
                  <TextAreaField name="reason" label="Alasan diskon" rows={2} defaultValue={inv.discount_reason} />
                  <SubmitButton>Simpan diskon</SubmitButton>
                </ActionForm>
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
