import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { MedicineForm } from "@/components/features/medicine-form";
import { ActionForm, Field, SelectField, SubmitButton } from "@/components/form";
import { formatDateTime, formatNumber } from "@/lib/format";
import { adjustStock, updateMedicine } from "@/app/actions/pharmacy";
import type { Medicine, Row } from "@/lib/types";

export const metadata: Metadata = { title: "Kelola stok obat" };


export default async function MedicineDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSession(["apoteker", "admin"]);
  const supabase = await createClient();
  const [{ data: medicine }, { data: moves }] = await Promise.all([
    supabase.from("medicines").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("stock_movements")
      .select("id, movement_type, quantity, balance_after, note, created_at, profiles(full_name)")
      .eq("medicine_id", id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  if (!medicine) notFound();
  const item = medicine as Medicine;

  return (
    <>
      <PageHeader title={`${item.name} ${item.strength ?? ""}`} description={`${item.code} | stok saat ini ${formatNumber(item.stock)} ${item.unit}`} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Tambah atau koreksi stok" description="Setiap perubahan tercatat di riwayat dengan nama petugas." />
          <CardBody>
            <ActionForm action={adjustStock.bind(null, item.id)} className="space-y-4">
              <SelectField
                name="movement_type"
                label="Jenis perubahan"
                required
                defaultValue="masuk"
                options={[
                  { value: "masuk", label: "Penerimaan obat (stok bertambah)" },
                  { value: "penyesuaian", label: "Koreksi stok (boleh negatif)" },
                ]}
              />
              <Field name="quantity" label={`Jumlah (${item.unit})`} required inputMode="numeric" hint="Untuk koreksi, isi angka negatif untuk mengurangi." />
              <Field name="note" label="Catatan" hint="Contoh: faktur PBF 0231 atau hasil stok opname." />
              <SubmitButton>Simpan perubahan stok</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Data obat" />
          <CardBody>
            <MedicineForm action={updateMedicine.bind(null, item.id)} medicine={item} />
          </CardBody>
        </Card>
      </div>

      <div className="mt-6">
        <h2 className="mb-3 text-lg font-semibold">Riwayat pergerakan stok</h2>
        {((moves ?? []) as Row[]).length === 0 ? (
          <p className="text-sm text-muted">Belum ada pergerakan stok untuk obat ini.</p>
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Waktu</Th>
                <Th>Jenis</Th>
                <Th>Jumlah</Th>
                <Th>Saldo</Th>
                <Th>Catatan</Th>
                <Th>Petugas</Th>
              </tr>
            </THead>
            <tbody>
              {((moves ?? []) as Row[]).map((move) => (
                <Tr key={move.id}>
                  <Td>{formatDateTime(move.created_at)}</Td>
                  <Td className="capitalize">{move.movement_type}</Td>
                  <Td className={`tabular font-medium ${move.quantity < 0 ? "text-bad" : "text-ok"}`}>
                    {move.quantity > 0 ? "+" : ""}
                    {formatNumber(move.quantity)}
                  </Td>
                  <Td className="tabular">{formatNumber(move.balance_after)}</Td>
                  <Td>{move.note ?? "-"}</Td>
                  <Td>{move.profiles?.full_name ?? "-"}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
    </>
  );
}
