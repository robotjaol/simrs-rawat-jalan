import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { MedicineForm } from "@/components/features/medicine-form";
import { createMedicine } from "@/app/actions/pharmacy";

export const metadata: Metadata = { title: "Tambah obat baru" };

export default async function NewMedicinePage() {
  await requireSession(["apoteker", "admin"]);
  return (
    <>
      <PageHeader title="Tambah obat baru" description="Stok awal ditambahkan setelah obat tersimpan." />
      <Card className="max-w-3xl">
        <CardBody>
          <MedicineForm action={createMedicine} />
        </CardBody>
      </Card>
    </>
  );
}
