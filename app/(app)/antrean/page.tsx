import Link from "next/link";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatusChip } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { ActionButton, ConfirmAction } from "@/components/form";
import { formatTime, pickDate, todayJakarta } from "@/lib/format";
import { VISIT_STATUS } from "@/lib/status";
import { callVisit, cancelVisit, markNoShow } from "@/app/actions/visits";
import { Field } from "@/components/form";
import type { Poli, Row } from "@/lib/types";

export const metadata: Metadata = { title: "Antrean" };


export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; poli?: string; status?: string; registered?: string }>;
}) {
  const params = await searchParams;
  const { profile } = await requireSession(["registrasi", "perawat", "dokter", "admin"]);
  const supabase = await createClient();
  const today = todayJakarta();
  const date = pickDate(params.date, today);

  const { data: polis } = await supabase.from("polis").select("id, name, queue_prefix").eq("is_active", true).order("queue_prefix");
  let query = supabase
    .from("visits")
    .select(
      "id, queue_code, queue_number, status, complaint, visit_type, created_at, called_at, poli_id, polis(name), patients(full_name, medical_record_no, allergies), profiles!visits_doctor_id_fkey(full_name)",
    )
    .eq("visit_date", date)
    .order("queue_number")
    .limit(300);
  if (params.poli) query = query.eq("poli_id", params.poli);
  if (params.status) query = query.eq("status", params.status);
  if (profile.role === "dokter") query = query.eq("doctor_id", profile.id);
  const { data } = await query;
  const visits = (data ?? []) as Row[];

  const role = profile.role;
  const canCall = true;
  const canClose = role === "registrasi" || role === "perawat" || role === "admin";
  const canCancel = role === "registrasi" || role === "admin";
  const canOpen = role === "perawat" || role === "dokter" || role === "admin";

  return (
    <>
      <PageHeader
        title="Antrean pasien"
        description="Panggil pasien sesuai urutan, lalu buka lembar pemeriksaan untuk tanda vital dan pemeriksaan dokter."
        actions={
          <Link href="/antrean/display" target="_blank" className={buttonClass("secondary")}>
            Buka layar antrean
          </Link>
        }
      />
      {params.registered ? (
        <p role="status" className="mb-4 rounded-md border border-ok/30 bg-ok-soft px-4 py-3 text-sm text-ok">
          Kunjungan terdaftar. Nomor antrean pasien: <span className="tabular font-semibold">{params.registered}</span>
        </p>
      ) : null}

      <form method="get" action="/antrean" className="mb-4 flex flex-wrap items-end gap-3">
        <Field name="date" label="Tanggal" type="date" defaultValue={date} className="w-44" />
        <div>
          <label htmlFor="poli" className="mb-1 block text-sm font-medium">
            Poli
          </label>
          <select id="poli" name="poli" defaultValue={params.poli ?? ""} className="min-h-11 rounded-md border border-line-strong bg-surface px-3 text-base">
            <option value="">Semua poli</option>
            {((polis ?? []) as Poli[]).map((poli) => (
              <option key={poli.id} value={poli.id}>
                {poli.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="status" className="mb-1 block text-sm font-medium">
            Status
          </label>
          <select id="status" name="status" defaultValue={params.status ?? ""} className="min-h-11 rounded-md border border-line-strong bg-surface px-3 text-base">
            <option value="">Semua status</option>
            {Object.entries(VISIT_STATUS).map(([value, item]) => (
              <option key={value} value={value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={buttonClass("primary")}>
          Tampilkan antrean
        </button>
      </form>

      {visits.length === 0 ? (
        <EmptyState
          title="Belum ada antrean"
          description="Tidak ada kunjungan pada tanggal dan filter ini. Pasien yang didaftarkan akan muncul di sini."
          action={
            role === "registrasi" || role === "admin" ? (
              <Link href="/registrasi" className={buttonClass("primary")}>
                Daftarkan kunjungan
              </Link>
            ) : undefined
          }
        />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Antrean</Th>
              <Th>Pasien</Th>
              <Th>Poli dan dokter</Th>
              <Th>Keluhan</Th>
              <Th>Daftar</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Aksi</span>
              </Th>
            </tr>
          </THead>
          <tbody>
            {visits.map((visit) => {
              const status = VISIT_STATUS[visit.status];
              const waiting = visit.status === "menunggu";
              const called = visit.status === "dipanggil";
              return (
                <Tr key={visit.id}>
                  <Td className="tabular text-base font-semibold">{visit.queue_code}</Td>
                  <Td>
                    {visit.patients?.full_name}
                    <span className="block text-muted">{visit.patients?.medical_record_no}</span>
                    {visit.patients?.allergies?.length > 0 ? <span className="block text-bad">Alergi: {visit.patients.allergies.join(", ")}</span> : null}
                  </Td>
                  <Td>
                    {visit.polis?.name}
                    <span className="block text-muted">{visit.profiles?.full_name}</span>
                  </Td>
                  <Td className="max-w-[220px]">{visit.complaint ?? "-"}</Td>
                  <Td className="tabular">{formatTime(visit.created_at)}</Td>
                  <Td>
                    <StatusChip tone={status.tone} label={status.label} />
                  </Td>
                  <Td>
                    <div className="flex flex-wrap justify-end gap-2">
                      {canCall && (waiting || called) ? (
                        <ActionButton action={callVisit.bind(null, visit.id)} variant="primary" successMessage={`Nomor ${visit.queue_code} dipanggil.`}>
                          {called ? "Panggil ulang" : "Panggil pasien"}
                        </ActionButton>
                      ) : null}
                      {canOpen && (called || visit.status === "diperiksa" || visit.status === "selesai") ? (
                        <Link href={`/pemeriksaan/${visit.id}`} className={buttonClass("secondary", "sm")}>
                          {visit.status === "selesai" ? "Lihat pemeriksaan" : "Buka pemeriksaan"}
                        </Link>
                      ) : null}
                      {canClose && (waiting || called) ? (
                        <ConfirmAction
                          action={markNoShow.bind(null, visit.id)}
                          trigger="Tandai tidak hadir"
                          triggerVariant="secondary"
                          title={`Tandai ${visit.queue_code} tidak hadir?`}
                          description={`${visit.patients?.full_name} tidak akan masuk antrean lagi hari ini.`}
                          confirmLabel="Tandai tidak hadir"
                        />
                      ) : null}
                      {canCancel && (waiting || called) ? (
                        <ConfirmAction
                          action={cancelVisit.bind(null, visit.id)}
                          trigger="Batalkan kunjungan"
                          title={`Batalkan kunjungan ${visit.queue_code}?`}
                          description={`Kunjungan ${visit.patients?.full_name} dan tagihannya akan dibatalkan. Tindakan ini tidak dapat diurungkan.`}
                          confirmLabel="Batalkan kunjungan"
                        >
                          <label htmlFor={`reason-${visit.id}`} className="mb-1 block text-sm font-medium">
                            Alasan pembatalan
                          </label>
                          <textarea
                            id={`reason-${visit.id}`}
                            name="reason"
                            required
                            rows={2}
                            className="w-full rounded-md border border-line-strong px-3 py-2 text-base"
                          />
                        </ConfirmAction>
                      ) : null}
                    </div>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </>
  );
}
