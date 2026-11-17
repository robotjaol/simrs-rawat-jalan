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
import { ActionButton, ConfirmAction } from "@/components/form";
import { findAllergyConflict } from "@/lib/allergy";
import { calcAge, formatDateTime, formatNumber, formatRupiah } from "@/lib/format";
import { RX_STATUS } from "@/lib/status";
import { cancelPrescription, dispensePrescription, processPrescription } from "@/app/actions/pharmacy";
import type { Row } from "@/lib/types";

export const metadata: Metadata = { title: "Detail resep" };


export default async function PrescriptionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSession(["apoteker", "admin"]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("prescriptions")
    .select(
      "*, patients(full_name, medical_record_no, birth_date, allergies), profiles!prescriptions_doctor_id_fkey(full_name), prescription_items(*, medicines(name, generic_name, strength, unit, stock))",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const rx = data as Row;
  const items = (rx.prescription_items ?? []) as Row[];
  const allergies: string[] = rx.patients?.allergies ?? [];
  const status = RX_STATUS[rx.status];
  const open = rx.status === "menunggu" || rx.status === "diproses";
  const final = rx.released_at !== null;
  const shortages = items.filter((item) => (item.medicines?.stock ?? 0) < item.quantity);
  const conflicts = items
    .map((item) => ({ item, allergy: findAllergyConflict(allergies, item.medicines?.name ?? "", item.medicines?.generic_name ?? null) }))
    .filter((entry) => entry.allergy);
  const total = items.reduce((sum, item) => sum + item.quantity * Number(item.unit_price), 0);

  return (
    <>
      <PageHeader
        title={`Resep ${rx.rx_no}`}
        description={`${rx.patients?.full_name} | ${rx.patients?.medical_record_no} | ${calcAge(rx.patients?.birth_date)} | dokter ${rx.profiles?.full_name}`}
        actions={
          <>
            <StatusChip tone={status.tone} label={status.label} />
            <Link href="/farmasi" className={buttonClass("secondary")}>
              Kembali ke daftar resep
            </Link>
          </>
        }
      />

      {allergies.length > 0 ? (
        <p role="alert" className="mb-4 rounded-md border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad">
          <span className="font-semibold">Riwayat alergi pasien:</span> {allergies.join(", ")}
        </p>
      ) : null}
      {conflicts.length > 0 ? (
        <p role="alert" className="mb-4 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
          Konfirmasi ke dokter sebelum menyerahkan: {conflicts.map((entry) => `${entry.item.medicines?.name} (alergi ${entry.allergy})`).join(", ")}.
        </p>
      ) : null}
      {open && !final ? (
        <p role="alert" className="mb-4 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
          Pemeriksaan pasien belum diselesaikan dokter. Resep baru dapat diproses setelah rekam medis dikunci.
        </p>
      ) : null}
      {open && shortages.length > 0 ? (
        <p role="alert" className="mb-4 rounded-md border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad">
          Stok tidak cukup untuk: {shortages.map((item) => item.medicines?.name).join(", ")}. Tambah stok lebih dulu di halaman stok obat.
        </p>
      ) : null}

      <Card>
        <CardHeader
          title="Daftar obat"
          action={
            open && final ? (
              <>
                {rx.status === "menunggu" ? (
                  <ActionButton action={processPrescription.bind(null, rx.id)} size="md">
                    Mulai proses resep
                  </ActionButton>
                ) : null}
                <ConfirmAction
                  action={dispensePrescription.bind(null, rx.id)}
                  trigger="Serahkan obat"
                  triggerVariant="primary"
                  triggerSize="md"
                  title={`Serahkan obat resep ${rx.rx_no}?`}
                  description="Stok akan dikurangi dan biaya obat masuk ke tagihan pasien. Tindakan ini tidak dapat diurungkan."
                  confirmLabel="Serahkan obat"
                  variant="primary"
                />
                <ConfirmAction
                  action={cancelPrescription.bind(null, rx.id)}
                  trigger="Batalkan resep"
                  triggerSize="md"
                  title={`Batalkan resep ${rx.rx_no}?`}
                  description="Resep tidak akan diproses dan pasien tidak ditagih untuk obat."
                  confirmLabel="Batalkan resep"
                />
              </>
            ) : undefined
          }
        />
        <CardBody className="p-0">
          <Table className="rounded-none border-0 shadow-none">
            <THead>
              <tr>
                <Th>Obat</Th>
                <Th>Jumlah</Th>
                <Th>Aturan pakai</Th>
                <Th>Stok tersedia</Th>
                <Th>Harga</Th>
                <Th>Subtotal</Th>
              </tr>
            </THead>
            <tbody>
              {items.map((item) => {
                const short = (item.medicines?.stock ?? 0) < item.quantity;
                return (
                  <Tr key={item.id}>
                    <Td>
                      {item.medicines?.name} {item.medicines?.strength}
                    </Td>
                    <Td className="tabular">
                      {item.quantity} {item.medicines?.unit}
                    </Td>
                    <Td>{item.dosage}</Td>
                    <Td className={`tabular ${short && open ? "font-medium text-bad" : ""}`}>{formatNumber(item.medicines?.stock)}</Td>
                    <Td className="tabular">{formatRupiah(item.unit_price)}</Td>
                    <Td className="tabular">{formatRupiah(item.quantity * Number(item.unit_price))}</Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </CardBody>
        <div className="flex flex-wrap justify-between gap-2 border-t border-line px-5 py-3 text-sm">
          <span className="text-muted">
            {rx.dispensed_at ? `Diserahkan ${formatDateTime(rx.dispensed_at)}` : `Dibuat ${formatDateTime(rx.created_at)}`}
          </span>
          <span className="tabular font-semibold">Total obat {formatRupiah(total)}</span>
        </div>
      </Card>
    </>
  );
}
