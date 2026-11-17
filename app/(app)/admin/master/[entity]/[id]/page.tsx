import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { updateMaster } from "@/app/actions/admin";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { MasterForm } from "@/components/features/master-form";
import { findEntity } from "@/lib/master";

export const metadata: Metadata = { title: "Ubah data master" };

export default async function MasterEditPage({ params }: { params: Promise<{ entity: string; id: string }> }) {
  const { entity: key, id: rawId } = await params;
  await requireSession(["admin"]);
  const entity = findEntity(key);
  if (!entity) notFound();
  const id = decodeURIComponent(rawId);
  const supabase = await createClient();
  const { data } = await supabase.from(entity.table).select("*").eq(entity.idField, id).maybeSingle();
  if (!data) notFound();
  return (
    <>
      <PageHeader title={`Ubah ${entity.title.toLowerCase()}`} description={entity.description} />
      <Card>
        <CardBody>
          <MasterForm entity={entity} action={updateMaster.bind(null, entity.key, id)} record={data as Record<string, unknown>} />
        </CardBody>
      </Card>
    </>
  );
}
