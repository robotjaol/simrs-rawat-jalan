import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { SearchBox } from "@/components/ui/search-box";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatusChip } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { findEntity } from "@/lib/master";
import { formatRupiah } from "@/lib/format";
import { pageNumber, safeSearch } from "@/lib/search";

export const metadata: Metadata = { title: "Data master" };
const PAGE_SIZE = 25;

export default async function MasterListPage({
  params,
  searchParams,
}: {
  params: Promise<{ entity: string }>;
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { entity: key } = await params;
  const sp = await searchParams;
  await requireSession(["admin"]);
  const entity = findEntity(key);
  if (!entity) notFound();
  const supabase = await createClient();
  const q = safeSearch(sp.q);
  const page = pageNumber(sp.page);
  const searchable = entity.fields.filter((field) => field.type === "text" && !field.nullable).map((field) => field.name);
  let query = supabase.from(entity.table).select("*", { count: "exact" });
  if (q && searchable.length > 0) query = query.or(searchable.map((name) => `${name}.ilike.%${q}%`).join(","));
  const { data, count } = await query.order(entity.orderBy).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const rows = (data ?? []) as Record<string, unknown>[];
  const base = `/admin/master/${entity.key}`;

  return (
    <>
      <PageHeader
        title={entity.title}
        description={entity.description}
        actions={
          <Link href={`${base}/baru`} className={buttonClass("primary")}>
            Tambah {entity.title.toLowerCase()}
          </Link>
        }
      />
      <div className="mb-4">
        <SearchBox action={base} value={q} label={`Cari ${entity.title.toLowerCase()}`} clearHref={base} />
      </div>
      {rows.length === 0 ? (
        <EmptyState title="Data tidak ditemukan" description="Ubah kata kunci pencarian atau tambahkan data baru." />
      ) : (
        <>
          <Table>
            <THead>
              <tr>
                {entity.listColumns.map((column) => (
                  <Th key={column.name}>{column.label}</Th>
                ))}
                <Th>
                  <span className="sr-only">Aksi</span>
                </Th>
              </tr>
            </THead>
            <tbody>
              {rows.map((row) => (
                <Tr key={String(row[entity.idField])}>
                  {entity.listColumns.map((column) => {
                    const value = row[column.name];
                    if (column.format === "bool") {
                      return (
                        <Td key={column.name}>{value ? <StatusChip tone="ok" label="Aktif" /> : <StatusChip label="Nonaktif" />}</Td>
                      );
                    }
                    if (column.format === "rupiah") return <Td key={column.name} className="tabular">{formatRupiah(value as number)}</Td>;
                    if (column.format === "percent") return <Td key={column.name} className="tabular">{String(value)} persen</Td>;
                    return <Td key={column.name}>{value == null ? "-" : String(value)}</Td>;
                  })}
                  <Td className="text-right">
                    <Link href={`${base}/${encodeURIComponent(String(row[entity.idField]))}`} className={buttonClass("secondary", "sm")}>
                      Ubah
                    </Link>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath={base} params={{ q }} />
        </>
      )}
    </>
  );
}
