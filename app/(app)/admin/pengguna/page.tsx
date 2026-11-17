import Link from "next/link";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { SearchBox } from "@/components/ui/search-box";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatusChip } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { ROLE_LABEL, type Role } from "@/lib/rbac";
import { safeSearch } from "@/lib/search";
import type { Poli, Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Pengguna" };

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; created?: string }>;
}) {
  const params = await searchParams;
  await requireSession(["admin"]);
  const supabase = await createClient();
  const q = safeSearch(params.q);
  let query = supabase.from("profiles").select("*").order("role").order("full_name");
  if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%`);
  const [{ data: users }, { data: polis }] = await Promise.all([
    query,
    supabase.from("polis").select("id,name"),
  ]);
  const poliName = new Map(((polis ?? []) as Pick<Poli, "id" | "name">[]).map((item) => [item.id, item.name]));
  const rows = (users ?? []) as Profile[];

  return (
    <>
      <PageHeader
        title="Pengguna"
        description="Kelola akun staf, peran, dan penempatan poli. Peran menentukan menu dan data yang dapat dibuka."
        actions={
          <Link href="/admin/pengguna/baru" className={buttonClass("primary")}>
            Tambah pengguna
          </Link>
        }
      />
      {params.created ? (
        <p role="status" className="mb-4 rounded-md border border-ok/30 bg-ok-soft px-4 py-3 text-sm text-ok">
          Akun baru dibuat. Berikan email dan kata sandi awal kepada pemiliknya secara langsung.
        </p>
      ) : null}
      <div className="mb-4">
        <SearchBox action="/admin/pengguna" value={q} label="Cari pengguna" placeholder="Nama atau email" clearHref="/admin/pengguna" />
      </div>
      {rows.length === 0 ? (
        <EmptyState title="Pengguna tidak ditemukan" description="Ubah kata kunci atau tambahkan pengguna baru." />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Nama</Th>
              <Th>Email</Th>
              <Th>Peran</Th>
              <Th>Poli</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Aksi</span>
              </Th>
            </tr>
          </THead>
          <tbody>
            {rows.map((user) => (
              <Tr key={user.id}>
                <Td className="font-medium">{user.full_name}</Td>
                <Td>{user.email}</Td>
                <Td>{ROLE_LABEL[user.role as Role]}</Td>
                <Td>{user.poli_id ? poliName.get(user.poli_id) ?? "-" : "-"}</Td>
                <Td>{user.is_active ? <StatusChip tone="ok" label="Aktif" /> : <StatusChip label="Nonaktif" />}</Td>
                <Td className="text-right">
                  <Link href={`/admin/pengguna/${user.id}`} className={buttonClass("secondary", "sm")}>
                    Ubah
                  </Link>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
