import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { updateUser } from "@/app/actions/admin";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { UserForm } from "@/components/features/user-form";
import type { Poli, Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Ubah pengguna" };

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSession(["admin"]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: user }, { data: polis }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.from("polis").select("*").eq("is_active", true).order("name"),
  ]);
  if (!user) notFound();
  const profile = user as Profile;
  return (
    <>
      <PageHeader title={profile.full_name} description="Ubah peran, penempatan, status akun, atau atur ulang kata sandi." />
      <Card>
        <CardBody>
          <UserForm action={updateUser.bind(null, id)} polis={(polis ?? []) as Poli[]} user={profile} />
        </CardBody>
      </Card>
    </>
  );
}
