import Link from "next/link";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { MASTER_ENTITIES } from "@/lib/master";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Data master" };

export default async function MasterIndexPage() {
  await requireSession(["admin"]);
  const supabase = await createClient();
  const counts = await Promise.all(
    MASTER_ENTITIES.map(async (entity) => {
      const { count } = await supabase.from(entity.table).select("*", { count: "exact", head: true });
      return count ?? 0;
    }),
  );
  return (
    <>
      <PageHeader title="Data master" description="Referensi yang dipakai di seluruh alur: poli, penjamin, tarif, tes laboratorium, dan diagnosis." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {MASTER_ENTITIES.map((entity, index) => (
          <Card key={entity.key}>
            <CardBody className="flex h-full flex-col gap-3">
              <div>
                <h2 className="text-base font-semibold">{entity.title}</h2>
                <p className="mt-1 text-sm text-muted">{entity.description}</p>
              </div>
              <p className="tabular text-2xl font-semibold">{formatNumber(counts[index])}</p>
              <Link href={`/admin/master/${entity.key}`} className={buttonClass("secondary", "md", "mt-auto self-start")}>
                Kelola {entity.title.toLowerCase()}
              </Link>
            </CardBody>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-sm text-muted">
        Obat dikelola apoteker di menu{" "}
        <Link href="/farmasi/stok" className="underline">
          Stok obat
        </Link>
        .
      </p>
    </>
  );
}
