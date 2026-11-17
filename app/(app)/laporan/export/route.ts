import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pickDate, todayJakarta } from "@/lib/format";
import { toCsv } from "@/lib/csv";
import type { Row } from "@/lib/types";


export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return new NextResponse("Sesi berakhir", { status: 401 });
  if (!["admin", "kasir"].includes(session.profile.role)) return new NextResponse("Akses ditolak", { status: 403 });

  const url = request.nextUrl;
  const today = todayJakarta();
  const from = pickDate(url.searchParams.get("from") ?? undefined, today.slice(0, 8) + "01");
  const to = pickDate(url.searchParams.get("to") ?? undefined, today);
  const type = url.searchParams.get("type");
  const supabase = await createClient();

  let body = "";
  if (type === "kunjungan") {
    const { data, error } = await supabase
      .from("visits")
      .select("visit_no, visit_date, queue_code, status, visit_type, patients(full_name, medical_record_no), polis(name), payers(name), profiles!visits_doctor_id_fkey(full_name)")
      .gte("visit_date", from)
      .lte("visit_date", to)
      .order("visit_date")
      .order("queue_number")
      .limit(10000);
    if (error) return new NextResponse("Gagal membuat laporan", { status: 500 });
    body = toCsv(
      ["Nomor kunjungan", "Tanggal", "Antrean", "Status", "Jenis", "No. RM", "Pasien", "Poli", "Dokter", "Penjamin"],
      ((data ?? []) as Row[]).map((row) => [
        row.visit_no, row.visit_date, row.queue_code, row.status, row.visit_type,
        row.patients?.medical_record_no, row.patients?.full_name, row.polis?.name, row.profiles?.full_name, row.payers?.name,
      ]),
    );
  } else if (type === "pembayaran") {
    const { data, error } = await supabase
      .from("payments")
      .select("payment_no, paid_at, amount, method, reference_no, invoices(invoice_no, patients(full_name, medical_record_no)), profiles(full_name)")
      .gte("paid_at", `${from}T00:00:00+07:00`)
      .lte("paid_at", `${to}T23:59:59+07:00`)
      .order("paid_at")
      .limit(10000);
    if (error) return new NextResponse("Gagal membuat laporan", { status: 500 });
    body = toCsv(
      ["Nomor pembayaran", "Waktu", "Nomor tagihan", "No. RM", "Pasien", "Metode", "Referensi", "Jumlah", "Kasir"],
      ((data ?? []) as Row[]).map((row) => [
        row.payment_no, row.paid_at, row.invoices?.invoice_no, row.invoices?.patients?.medical_record_no,
        row.invoices?.patients?.full_name, row.method, row.reference_no, row.amount, row.profiles?.full_name,
      ]),
    );
  } else {
    return new NextResponse("Jenis laporan tidak dikenal", { status: 400 });
  }

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="laporan-${type}-${from}-${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
