import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createUser } from "@/app/actions/admin";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { UserForm } from "@/components/features/user-form";
import type { Poli } from "@/lib/types";

export const metadata: Metadata = { title: "Tambah pengguna" };

export default async function NewUserPage() {
  await requireSession(["admin"]);
  const supabase = await createClient();
  const { data } = await supabase.from("polis").select("*").eq("is_active", true).order("name");
  return (
    <>
      <PageHeader title="Tambah pengguna" description="Akun langsung aktif dan dapat masuk dengan email dan kata sandi awal." />
      <Card>
        <CardBody>
          <UserForm action={createUser} polis={(data ?? []) as Poli[]} />
        </CardBody>
      </Card>
    </>
  );
}
