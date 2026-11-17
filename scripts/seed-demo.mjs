// Seed demo staff, schedules, stock and sample patients
// Usage: npm run seed:demo  (reads .env.local)
// Demo password comes from DEMO_PASSWORD, or is generated and printed once.
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Gagal: NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di .env.local");
  process.exit(1);
}
const password = process.env.DEMO_PASSWORD || `Demo-${randomBytes(6).toString("hex")}`;
if (password.length < 10) {
  console.error("Gagal: DEMO_PASSWORD minimal 10 karakter");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

async function must(promise, label) {
  const { data, error } = await promise;
  if (error) {
    console.error(`Gagal pada ${label}: ${error.message}`);
    process.exit(1);
  }
  return data;
}

async function ensureUser(email, profile) {
  let userId = null;
  const created = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) {
    const list = await supabase.auth.admin.listUsers({ page: 1, perPage: 500 });
    userId = list.data?.users.find((u) => u.email?.toLowerCase() === email)?.id ?? null;
    if (!userId) {
      console.error(`Gagal membuat ${email}: ${created.error.message}`);
      process.exit(1);
    }
    await supabase.auth.admin.updateUserById(userId, { password });
  } else {
    userId = created.data.user.id;
  }
  await must(supabase.from("profiles").upsert({ id: userId, email, is_active: true, ...profile }, { onConflict: "id" }), `profil ${email}`);
  return userId;
}

const polis = await must(supabase.from("polis").select("id,code"), "baca poli");
if (polis.length === 0) {
  console.error("Gagal: data poli kosong. Jalankan migrasi 20261114000004_reference_data.sql terlebih dahulu.");
  process.exit(1);
}
const poliId = Object.fromEntries(polis.map((p) => [p.code, p.id]));

const staff = [
  ["registrasi@simrs.test", { full_name: "Rina Wulandari", role: "registrasi" }],
  ["perawat@simrs.test", { full_name: "Budi Santoso", role: "perawat" }],
  ["apoteker@simrs.test", { full_name: "Apt. Maya Kusuma", role: "apoteker" }],
  ["lab@simrs.test", { full_name: "Dewi Lestari", role: "analis_lab" }],
  ["kasir@simrs.test", { full_name: "Fajar Nugroho", role: "kasir" }],
];
for (const [email, profile] of staff) await ensureUser(email, profile);

const doctors = [
  ["dr.umum@simrs.test", "dr. Arief Pratama", "UMUM", "Dokter umum", "STR-0001"],
  ["dr.anak@simrs.test", "dr. Sinta Maharani, Sp.A", "ANAK", "Spesialis anak", "STR-0002"],
  ["dr.dalam@simrs.test", "dr. Hendra Wijaya, Sp.PD", "PDAL", "Spesialis penyakit dalam", "STR-0003"],
  ["dr.obgyn@simrs.test", "dr. Laras Ayu, Sp.OG", "OBGYN", "Spesialis kandungan", "STR-0004"],
  ["dr.gigi@simrs.test", "drg. Yoga Permana", "GIGI", "Dokter gigi", "STR-0005"],
];
for (const [email, name, poli, spec, str] of doctors) {
  const id = await ensureUser(email, {
    full_name: name,
    role: "dokter",
    poli_id: poliId[poli],
    specialization: spec,
    str_number: str,
  });
  await supabase.from("doctor_schedules").delete().eq("doctor_id", id);
  const rows = [];
  for (let day = 0; day <= 6; day += 1) {
    rows.push({ doctor_id: id, day_of_week: day, start_time: "08:00", end_time: "14:00", quota: 30 });
  }
  await must(supabase.from("doctor_schedules").insert(rows), `jadwal ${email}`);
}

// opening stock only where stock is still zero
const medicines = await must(supabase.from("medicines").select("id,stock,min_stock"), "baca obat");
let stocked = 0;
for (const med of medicines) {
  if (med.stock > 0) continue;
  const qty = Math.max(med.min_stock * 4, 50);
  await must(supabase.from("medicines").update({ stock: qty }).eq("id", med.id), "stok awal");
  await must(
    supabase.from("stock_movements").insert({
      medicine_id: med.id,
      movement_type: "masuk",
      quantity: qty,
      balance_after: qty,
      note: "Stok awal demo",
    }),
    "riwayat stok",
  );
  stocked += 1;
}

const payers = await must(supabase.from("payers").select("id,payer_type"), "baca penjamin");
const payerOf = (type) => payers.find((p) => p.payer_type === type)?.id ?? null;
const patients = [
  { nik: "3578010101900001", full_name: "Siti Aminah", birth_place: "Surabaya", birth_date: "1990-01-01", sex: "P", address: "Jl. Keputih Tegal 12, Surabaya", phone: "081234560001", allergies: ["penisilin"], payer_id: payerOf("umum") },
  { nik: "3578020202850002", full_name: "Bambang Hartono", birth_place: "Malang", birth_date: "1985-02-02", sex: "L", address: "Jl. Raya ITS 5, Surabaya", phone: "081234560002", allergies: [], payer_id: payerOf("bpjs"), payer_member_no: "0001234567890" },
  { nik: "3578030303150003", full_name: "Aisyah Putri", birth_place: "Surabaya", birth_date: "2015-03-03", sex: "P", address: "Jl. Manyar Kertoarjo 8, Surabaya", phone: "081234560003", allergies: ["amoxicillin"], payer_id: payerOf("asuransi"), payer_member_no: "ASR-77881" },
  { nik: "3578040404700004", full_name: "Slamet Riyadi", birth_place: "Sidoarjo", birth_date: "1970-04-04", sex: "L", address: "Jl. Gubeng Kertajaya 21, Surabaya", phone: "081234560004", allergies: [], payer_id: payerOf("umum") },
];
let added = 0;
for (const patient of patients) {
  const exists = await supabase.from("patients").select("id").eq("nik", patient.nik).maybeSingle();
  if (exists.data) continue;
  await must(supabase.from("patients").insert(patient), `pasien ${patient.full_name}`);
  added += 1;
}

console.log("Seed demo selesai.");
console.log(`Obat diberi stok awal: ${stocked}. Pasien contoh baru: ${added}.`);
console.log("Akun demo (kata sandi sama untuk semua):");
for (const [email] of [...staff, ...doctors]) console.log(`  ${email}`);
console.log(`Kata sandi: ${password}`);
console.log("Jangan gunakan akun demo di lingkungan produksi.");
