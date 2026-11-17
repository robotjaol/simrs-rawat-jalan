import Link from "next/link";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardHeader } from "@/components/ui/card";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatusChip } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { formatDate, formatRupiah, todayJakarta } from "@/lib/format";
import { INVOICE_STATUS, LAB_STATUS, RX_STATUS, VISIT_STATUS } from "@/lib/status";
import { ROLE_LABEL, type Role } from "@/lib/rbac";
import type { Row } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard" };

type Stats = {
  visits_today: number;
  waiting: number;
  in_progress: number;
  done: number;
  rx_pending: number;
  lab_pending: number;
  low_stock: number;
  unpaid: number;
  revenue_today?: number;
};


export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const { profile } = await requireSession();
  const supabase = await createClient();
  const { data } = await supabase.rpc("dashboard_stats");
  const stats = (data ?? {}) as Stats;
  const role = profile.role as Role;
  const today = todayJakarta();

  const cards: { label: string; value: string | number; href?: string; tone?: "warn" | "ok" }[] = [];
  const clinical: Role[] = ["admin", "registrasi", "dokter", "perawat"];
  if (clinical.includes(role)) {
    cards.push(
      { label: "Kunjungan hari ini", value: stats.visits_today ?? 0, href: "/antrean" },
      { label: "Menunggu dipanggil", value: stats.waiting ?? 0, href: "/antrean", tone: stats.waiting > 0 ? "warn" : undefined },
      { label: "Sedang dilayani", value: stats.in_progress ?? 0, href: "/antrean" },
      { label: "Selesai diperiksa", value: stats.done ?? 0, tone: "ok" },
    );
  }
  if (role === "apoteker" || role === "admin") {
    cards.push(
      { label: "Resep menunggu", value: stats.rx_pending ?? 0, href: "/farmasi", tone: stats.rx_pending > 0 ? "warn" : undefined },
      { label: "Obat stok menipis", value: stats.low_stock ?? 0, href: "/farmasi/stok", tone: stats.low_stock > 0 ? "warn" : undefined },
    );
  }
  if (role === "analis_lab" || role === "admin" || role === "dokter") {
    cards.push({ label: "Order lab berjalan", value: stats.lab_pending ?? 0, href: "/laboratorium", tone: stats.lab_pending > 0 ? "warn" : undefined });
  }
  if (role === "kasir" || role === "admin") {
    cards.push(
      { label: "Tagihan belum lunas", value: stats.unpaid ?? 0, href: "/billing", tone: stats.unpaid > 0 ? "warn" : undefined },
      { label: "Pendapatan hari ini", value: formatRupiah(stats.revenue_today ?? 0), href: "/laporan" },
    );
  }

  let workTitle = "";
  let workBody: React.ReactNode = null;

  if (role === "dokter" || role === "perawat") {
    workTitle = role === "dokter" ? "Pasien Anda hari ini" : "Pasien yang perlu ditangani";
    let query = supabase
      .from("visits")
      .select("id, queue_code, status, complaint, patients(full_name, medical_record_no), polis(name)")
      .eq("visit_date", today)
      .in("status", ["menunggu", "dipanggil", "diperiksa"])
      .order("queue_number");
    if (role === "dokter") query = query.eq("doctor_id", profile.id);
    const { data: rows } = await query.limit(8);
    const list = (rows ?? []) as Row[];
    workBody =
      list.length === 0 ? (
        <EmptyState title="Belum ada pasien dalam antrean" description="Pasien yang sudah terdaftar hari ini akan muncul di sini." />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Antrean</Th>
              <Th>Pasien</Th>
              <Th>Keluhan</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Aksi</span>
              </Th>
            </tr>
          </THead>
          <tbody>
            {list.map((visit) => (
              <Tr key={visit.id}>
                <Td className="tabular font-medium">{visit.queue_code}</Td>
                <Td>
                  {visit.patients?.full_name}
                  <span className="block text-muted">{visit.patients?.medical_record_no}</span>
                </Td>
                <Td className="max-w-[240px] truncate">{visit.complaint ?? "-"}</Td>
                <Td>
                  <StatusChip tone={VISIT_STATUS[visit.status].tone} label={VISIT_STATUS[visit.status].label} />
                </Td>
                <Td className="text-right">
                  <Link href={`/pemeriksaan/${visit.id}`} className={buttonClass("secondary", "sm")}>
                    Buka pemeriksaan
                  </Link>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      );
  } else if (role === "apoteker") {
    workTitle = "Resep yang perlu diproses";
    const { data: rows } = await supabase
      .from("prescriptions")
      .select("id, rx_no, status, created_at, patients(full_name)")
      .in("status", ["menunggu", "diproses"])
      .not("released_at", "is", null)
      .order("created_at")
      .limit(8);
    const list = (rows ?? []) as Row[];
    workBody =
      list.length === 0 ? (
        <EmptyState title="Tidak ada resep menunggu" description="Resep dari dokter akan muncul di sini setelah pemeriksaan selesai." />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Nomor resep</Th>
              <Th>Pasien</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Aksi</span>
              </Th>
            </tr>
          </THead>
          <tbody>
            {list.map((rx) => (
              <Tr key={rx.id}>
                <Td className="tabular font-medium">{rx.rx_no}</Td>
                <Td>{rx.patients?.full_name}</Td>
                <Td>
                  <StatusChip tone={RX_STATUS[rx.status].tone} label={RX_STATUS[rx.status].label} />
                </Td>
                <Td className="text-right">
                  <Link href={`/farmasi/${rx.id}`} className={buttonClass("secondary", "sm")}>
                    Buka resep
                  </Link>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      );
  } else if (role === "analis_lab") {
    workTitle = "Order laboratorium berjalan";
    const { data: rows } = await supabase
      .from("lab_orders")
      .select("id, order_no, status, patients(full_name)")
      .in("status", ["dipesan", "diproses"])
      .order("created_at")
      .limit(8);
    const list = (rows ?? []) as Row[];
    workBody =
      list.length === 0 ? (
        <EmptyState title="Tidak ada order laboratorium" description="Order dari dokter akan muncul di sini." />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Nomor order</Th>
              <Th>Pasien</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Aksi</span>
              </Th>
            </tr>
          </THead>
          <tbody>
            {list.map((order) => (
              <Tr key={order.id}>
                <Td className="tabular font-medium">{order.order_no}</Td>
                <Td>{order.patients?.full_name}</Td>
                <Td>
                  <StatusChip tone={LAB_STATUS[order.status].tone} label={LAB_STATUS[order.status].label} />
                </Td>
                <Td className="text-right">
                  <Link href={`/laboratorium/${order.id}`} className={buttonClass("secondary", "sm")}>
                    Isi hasil
                  </Link>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      );
  } else if (role === "kasir") {
    workTitle = "Tagihan yang perlu dibayar";
    const { data: rows } = await supabase
      .from("invoices")
      .select("id, invoice_no, status, total_due, paid_amount, patients(full_name), visits!inner(status)")
      .in("status", ["belum_bayar", "sebagian"])
      .eq("visits.status", "selesai")
      .order("created_at")
      .limit(8);
    const list = (rows ?? []) as Row[];
    workBody =
      list.length === 0 ? (
        <EmptyState title="Tidak ada tagihan terbuka" description="Tagihan muncul setelah pemeriksaan pasien selesai." />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Nomor tagihan</Th>
              <Th>Pasien</Th>
              <Th>Sisa bayar</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Aksi</span>
              </Th>
            </tr>
          </THead>
          <tbody>
            {list.map((inv) => (
              <Tr key={inv.id}>
                <Td className="tabular font-medium">{inv.invoice_no}</Td>
                <Td>{inv.patients?.full_name}</Td>
                <Td className="tabular">{formatRupiah(Number(inv.total_due) - Number(inv.paid_amount))}</Td>
                <Td>
                  <StatusChip tone={INVOICE_STATUS[inv.status].tone} label={INVOICE_STATUS[inv.status].label} />
                </Td>
                <Td className="text-right">
                  <Link href={`/billing/${inv.id}`} className={buttonClass("secondary", "sm")}>
                    Buka tagihan
                  </Link>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      );
  } else if (role === "registrasi") {
    workTitle = "Mulai dari sini";
    workBody = (
      <EmptyState
        title="Daftarkan kunjungan pasien"
        description="Cari pasien lama atau tambah pasien baru, lalu pilih poli dan dokter untuk mendapatkan nomor antrean."
        action={
          <>
            <Link href="/registrasi" className={buttonClass("primary")}>
              Daftarkan kunjungan
            </Link>
            <Link href="/pasien/baru" className={buttonClass("secondary")}>
              Tambah pasien baru
            </Link>
          </>
        }
      />
    );
  }

  return (
    <>
      <PageHeader
        title={`Selamat bekerja, ${profile.full_name.split(" ")[0]}`}
        description={`${ROLE_LABEL[role]} | ${formatDate(today)}`}
      />
      {denied ? (
        <p role="alert" className="mb-4 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
          Halaman yang Anda buka tidak tersedia untuk peran {ROLE_LABEL[role]}. Gunakan menu di samping.
        </p>
      ) : null}
      {cards.length > 0 ? (
        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <StatCard key={card.label} {...card} />
          ))}
        </div>
      ) : null}
      {workBody ? (
        <Card className="border-0 bg-transparent shadow-none">
          <CardHeader title={workTitle} />
          <div className="pt-4">{workBody}</div>
        </Card>
      ) : null}
    </>
  );
}
