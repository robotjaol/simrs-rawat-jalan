import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createMaster } from "@/app/actions/admin";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { MasterForm } from "@/components/features/master-form";
import { findEntity } from "@/lib/master";

export const metadata: Metadata = { title: "Tambah data master" };

export default async function MasterCreatePage({ params }: { params: Promise<{ entity: string }> }) {
  const { entity: key } = await params;
  await requireSession(["admin"]);
  const entity = findEntity(key);
  if (!entity) notFound();
  return (
    <>
      <PageHeader title={`Tambah ${entity.title.toLowerCase()}`} description={entity.description} />
      <Card>
        <CardBody>
          <MasterForm entity={entity} action={createMaster.bind(null, entity.key)} />
        </CardBody>
      </Card>
    </>
  );
}
