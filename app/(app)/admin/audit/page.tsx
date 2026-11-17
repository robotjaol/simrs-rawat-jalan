import Link from "next/link";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatusChip } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { pageNumber } from "@/lib/search";

export const metadata: Metadata = { title: "Jejak audit" };
const PAGE_SIZE = 30;

const ACTION_TONE: Record<string, "ok" | "warn" | "bad"> = { INSERT: "ok", UPDATE: "warn", DELETE: "bad" };
const ACTION_LABEL: Record<string, string> = { INSERT: "Tambah", UPDATE: "Ubah", DELETE: "Hapus" };

type AuditRow = {
  id: number;
  table_name: string;
  record_id: string | null;
  action: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  actor_id: string | null;
  created_at: string;
};

function changedKeys(row: AuditRow) {
  if (row.action === "INSERT") return "Data baru dibuat";
  if (row.action === "DELETE") return "Data dihapus";
  const before = row.old_data ?? {};
  const after = row.new_data ?? {};
  const keys = Object.keys(after).filter((key) => key !== "updated_at" && JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  return keys.length > 0 ? keys.join(", ") : "Tanpa perubahan isi";
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string; action?: string; page?: string }>;
}) {
  const sp = await searchParams;
  await requireSession(["admin"]);
  const supabase = await createClient();
  const page = pageNumber(sp.page);
  const table = sp.table && /^[a-z_]+$/.test(sp.table) ? sp.table : "";
  const action = sp.action && ["INSERT", "UPDATE", "DELETE"].includes(sp.action) ? sp.action : "";

  let query = supabase.from("audit_logs").select("*", { count: "exact" });
  if (table) query = query.eq("table_name", table);
  if (action) query = query.eq("action", action);
  const [{ data, count }, { data: profiles }, { data: tableRows }] = await Promise.all([
    query.order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.from("profiles").select("id,full_name"),
    supabase.from("audit_logs").select("table_name").limit(2000),
  ]);
  const rows = (data ?? []) as AuditRow[];
  const actors = new Map(((profiles ?? []) as { id: string; full_name: string }[]).map((p) => [p.id, p.full_name]));
  const tables = [...new Set(((tableRows ?? []) as { table_name: string }[]).map((r) => r.table_name))].sort();

  return (
    <>
      <PageHeader
        title="Jejak audit"
        description="Catatan otomatis setiap penambahan, perubahan, dan penghapusan data penting. Catatan tidak dapat diubah dari aplikasi."
      />
      <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="table" className="mb-1 block text-sm font-medium">
            Tabel
          </label>
          <select id="table" name="table" defaultValue={table} className="min-h-11 rounded-md border bg-surface px-3 text-base">
            <option value="">Semua tabel</option>
            {tables.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="action" className="mb-1 block text-sm font-medium">
            Aksi
          </label>
          <select id="action" name="action" defaultValue={action} className="min-h-11 rounded-md border bg-surface px-3 text-base">
            <option value="">Semua aksi</option>
            <option value="INSERT">Tambah</option>
            <option value="UPDATE">Ubah</option>
            <option value="DELETE">Hapus</option>
          </select>
        </div>
        <button type="submit" className={buttonClass("primary")}>
          Terapkan filter
        </button>
        {table || action ? (
          <Link href="/admin/audit" className={buttonClass("secondary")}>
            Hapus filter
          </Link>
        ) : null}
      </form>
      {rows.length === 0 ? (
        <EmptyState title="Belum ada catatan" description="Catatan muncul setelah ada perubahan data. Coba hapus filter bila ada." />
      ) : (
        <>
          <Table>
            <THead>
              <tr>
                <Th>Waktu</Th>
                <Th>Pelaku</Th>
                <Th>Aksi</Th>
                <Th>Tabel</Th>
                <Th>Kolom berubah</Th>
              </tr>
            </THead>
            <tbody>
              {rows.map((row) => (
                <Tr key={row.id}>
                  <Td className="tabular whitespace-nowrap">{formatDateTime(row.created_at)}</Td>
                  <Td>{row.actor_id ? actors.get(row.actor_id) ?? "Akun dihapus" : "Sistem"}</Td>
                  <Td>
                    <StatusChip tone={ACTION_TONE[row.action] ?? "neutral"} label={ACTION_LABEL[row.action] ?? row.action} />
                  </Td>
                  <Td className="font-mono text-sm">{row.table_name}</Td>
                  <Td className="max-w-xs break-words text-sm">{changedKeys(row)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/admin/audit" params={{ table, action }} />
        </>
      )}
    </>
  );
}
