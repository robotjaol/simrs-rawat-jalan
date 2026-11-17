import Link from "next/link";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Field } from "@/components/form";
import { buttonClass } from "@/components/ui/button";
import { formatDate, formatNumber, formatRupiah, pickDate, todayJakarta } from "@/lib/format";
import { PAYMENT_METHODS, VISIT_STATUS } from "@/lib/status";

export const metadata: Metadata = { title: "Laporan" };

type Summary = {
  visits_total: number;
  visits_by_status: Record<string, number>;
  visits_by_poli: { name: string; count: number }[];
  visits_by_day: { date: string; count: number }[];
  revenue_total: number;
  revenue_by_method: { method: string; amount: number }[];
  top_diagnoses: { code: string; name: string; count: number }[];
  avg_wait_minutes: number | null;
};

function Bar({ label, value, max, text }: { label: string; value: number; max: number; text: string }) {
  const width = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="tabular font-medium">{text}</span>
      </div>
      <div className="mt-1 h-2 rounded-sm bg-slate-soft">
        <div className="h-2 rounded-sm bg-accent" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function monthStart(today: string) {
  return today.slice(0, 8) + "01";
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const params = await searchParams;
  await requireSession(["admin", "kasir"]);
  const today = todayJakarta();
  const from = pickDate(params.from, monthStart(today));
  const to = pickDate(params.to, today);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_summary", { p_from: from, p_to: to });
  const summary = (data ?? null) as Summary | null;

  const maxPoli = Math.max(0, ...(summary?.visits_by_poli ?? []).map((item) => item.count));
  const maxDay = Math.max(0, ...(summary?.visits_by_day ?? []).map((item) => item.count));
  const maxRevenue = Math.max(0, ...(summary?.revenue_by_method ?? []).map((item) => Number(item.amount)));
  const maxDx = Math.max(0, ...(summary?.top_diagnoses ?? []).map((item) => item.count));
  const query = `from=${from}&to=${to}`;

  return (
    <>
      <PageHeader
        title="Laporan"
        description={`Periode ${formatDate(from)} sampai ${formatDate(to)}`}
        actions={
          <>
            <a href={`/laporan/export?type=kunjungan&${query}`} className={buttonClass("secondary")}>
              Unduh CSV kunjungan
            </a>
            <a href={`/laporan/export?type=pembayaran&${query}`} className={buttonClass("secondary")}>
              Unduh CSV pembayaran
            </a>
          </>
        }
      />
      <form action="/laporan" method="get" className="mb-6 flex flex-wrap items-end gap-3">
        <Field name="from" label="Dari tanggal" type="date" defaultValue={from} className="w-44" />
        <Field name="to" label="Sampai tanggal" type="date" defaultValue={to} className="w-44" />
        <button type="submit" className={buttonClass("primary")}>
          Tampilkan laporan
        </button>
        <Link href="/laporan" className={buttonClass("secondary")}>
          Bulan ini
        </Link>
      </form>

      {error || !summary ? (
        <p role="alert" className="rounded-md border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad">
          {error?.message ?? "Laporan belum dapat dimuat."} Periksa rentang tanggal (maksimal 366 hari).
        </p>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total kunjungan" value={formatNumber(summary.visits_total)} />
            <StatCard label="Pendapatan diterima" value={formatRupiah(summary.revenue_total)} />
            <StatCard label="Kunjungan selesai" value={formatNumber(summary.visits_by_status.selesai ?? 0)} tone="ok" />
            <StatCard
              label="Rata-rata waktu tunggu"
              value={summary.avg_wait_minutes !== null ? `${summary.avg_wait_minutes} menit` : "-"}
              hint="Dari pendaftaran sampai mulai diperiksa"
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader title="Kunjungan per poli" />
              <CardBody className="space-y-3">
                {summary.visits_by_poli.length === 0 ? <p className="text-sm text-muted">Tidak ada data.</p> : null}
                {summary.visits_by_poli.map((item) => (
                  <Bar key={item.name} label={item.name} value={item.count} max={maxPoli} text={formatNumber(item.count)} />
                ))}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Pendapatan per metode bayar" />
              <CardBody className="space-y-3">
                {summary.revenue_by_method.length === 0 ? <p className="text-sm text-muted">Tidak ada pembayaran pada periode ini.</p> : null}
                {summary.revenue_by_method.map((item) => (
                  <Bar key={item.method} label={PAYMENT_METHODS[item.method] ?? item.method} value={Number(item.amount)} max={maxRevenue} text={formatRupiah(item.amount)} />
                ))}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="10 diagnosis terbanyak" />
              <CardBody className="space-y-3">
                {summary.top_diagnoses.length === 0 ? <p className="text-sm text-muted">Belum ada diagnosis pada periode ini.</p> : null}
                {summary.top_diagnoses.map((item) => (
                  <Bar key={item.code} label={`${item.code} ${item.name}`} value={item.count} max={maxDx} text={formatNumber(item.count)} />
                ))}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Kunjungan per status" />
              <CardBody className="space-y-2">
                {Object.entries(summary.visits_by_status).map(([key, value]) => (
                  <div key={key} className="flex justify-between text-sm">
                    <span>{VISIT_STATUS[key]?.label ?? key}</span>
                    <span className="tabular font-medium">{formatNumber(value)}</span>
                  </div>
                ))}
                {Object.keys(summary.visits_by_status).length === 0 ? <p className="text-sm text-muted">Tidak ada data.</p> : null}
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader title="Kunjungan per hari" />
            <CardBody className="space-y-2">
              {summary.visits_by_day.length === 0 ? <p className="text-sm text-muted">Tidak ada data.</p> : null}
              {summary.visits_by_day.map((item) => (
                <Bar key={item.date} label={formatDate(item.date)} value={item.count} max={maxDay} text={formatNumber(item.count)} />
              ))}
            </CardBody>
          </Card>
        </div>
      )}
    </>
  );
}
