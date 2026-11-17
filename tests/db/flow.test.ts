import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectError, type Db } from "./harness";

const ids = {
  admin: "00000000-0000-0000-0000-000000000001",
  reg: "00000000-0000-0000-0000-000000000002",
  doc: "00000000-0000-0000-0000-000000000003",
  doc2: "00000000-0000-0000-0000-000000000004",
  nurse: "00000000-0000-0000-0000-000000000005",
  pharm: "00000000-0000-0000-0000-000000000006",
  lab: "00000000-0000-0000-0000-000000000007",
  cash: "00000000-0000-0000-0000-000000000008",
};

let db: Db;
let poliId: string;
let umumPayer: string;
let bpjsPayer: string;
const ctx: Record<string, string> = {};

async function one<T = Record<string, any>>(user: string, sql: string, params: unknown[] = []) {
  const rows = await asUser<T>(db, user, sql, params);
  return rows[0];
}

beforeAll(async () => {
  db = await createDb();
  const roles: [string, string, string][] = [
    [ids.admin, "Admin Sistem", "admin"],
    [ids.reg, "Rina Registrasi", "registrasi"],
    [ids.doc, "dr. Budi Santoso", "dokter"],
    [ids.doc2, "dr. Citra Lestari", "dokter"],
    [ids.nurse, "Nur Perawat", "perawat"],
    [ids.pharm, "Apt. Putri", "apoteker"],
    [ids.lab, "Lukman Analis", "analis_lab"],
    [ids.cash, "Kiki Kasir", "kasir"],
  ];
  poliId = (await db.query<{ id: string }>("select id from polis where code = 'UMUM'")).rows[0].id;
  umumPayer = (await db.query<{ id: string }>("select id from payers where payer_type = 'umum'")).rows[0].id;
  bpjsPayer = (await db.query<{ id: string }>("select id from payers where payer_type = 'bpjs'")).rows[0].id;
  for (const [id, name, role] of roles) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${role}-${id.slice(-1)}@rs.test`]);
    const poli = role === "dokter" ? poliId : null;
    await db.query("insert into profiles (id, full_name, role, poli_id) values ($1, $2, $3, $4)", [id, name, role, poli]);
  }
  for (const doctor of [ids.doc, ids.doc2]) {
    for (let day = 0; day < 7; day++) {
      await db.query(
        "insert into doctor_schedules (doctor_id, day_of_week, start_time, end_time, quota) values ($1, $2, '08:00', '14:00', 3)",
        [doctor, day],
      );
    }
  }
}, 60000);

describe("access control", () => {
  it("lets registration create patients", async () => {
    const row = await one(
      ids.reg,
      `insert into patients (full_name, birth_date, sex, address, allergies)
       values ('Siti Aminah', '1990-05-12', 'P', 'Jl. Melati 5', array['penisilin']) returning id, medical_record_no`,
    );
    expect(row.medical_record_no).toMatch(/^RM-\d{6}$/);
    ctx.patient1 = row.id;
    const second = await one(
      ids.reg,
      `insert into patients (full_name, birth_date, sex, address, payer_id, payer_member_no)
       values ('Agus Prasetyo', '1975-01-20', 'L', 'Jl. Kenanga 9', $1, '0001234567890') returning id`,
      [bpjsPayer],
    );
    ctx.patient2 = second.id;
  });

  it("blocks nurse from creating patients", async () => {
    await expectError(
      asUser(db, ids.nurse, `insert into patients (full_name, birth_date, sex, address) values ('X Y', '2000-01-01', 'L', 'a')`),
      /row-level security/i,
    );
  });

  it("rejects invalid NIK", async () => {
    await expectError(
      asUser(db, ids.reg, `insert into patients (full_name, birth_date, sex, address, nik) values ('Nik Salah', '2000-01-01', 'L', 'a', '123')`),
      /check constraint/i,
    );
  });

  it("denies patients to anonymous users but exposes queue board", async () => {
    await expectError(asUser(db, null, "select * from patients"), /permission denied/);
    const board = await asUser(db, null, "select * from queue_display()");
    expect(board.length).toBe(5);
  });

  it("limits audit logs to admin", async () => {
    expect((await asUser(db, ids.doc, "select * from audit_logs")).length).toBe(0);
    expect((await asUser(db, ids.admin, "select * from audit_logs")).length).toBeGreaterThan(0);
  });

  it("stops cashier from reading encounters", async () => {
    expect((await asUser(db, ids.cash, "select * from encounters")).length).toBe(0);
  });
});

describe("registration and queue", () => {
  it("issues sequential queue numbers", async () => {
    const first = await one(ids.reg, "select * from register_visit($1, $2, $3, $4, 'Demam tiga hari')", [ctx.patient1, poliId, ids.doc, umumPayer]);
    expect(first.queue_code).toBe("A-001");
    expect(first.visit_type).toBe("baru");
    ctx.visit1 = first.id;
    const second = await one(ids.reg, "select * from register_visit($1, $2, $3, $4, 'Kontrol', '0001234567890')", [ctx.patient2, poliId, ids.doc, bpjsPayer]);
    expect(second.queue_code).toBe("A-002");
    ctx.visit2 = second.id;
  });

  it("creates invoice with consultation fee", async () => {
    const invoice = await one(ids.cash, "select * from invoices where visit_id = $1", [ctx.visit1]);
    expect(Number(invoice.subtotal)).toBe(75000);
    expect(invoice.status).toBe("belum_bayar");
  });

  it("rejects duplicate active visit", async () => {
    await expectError(
      asUser(db, ids.reg, "select * from register_visit($1, $2, $3, $4)", [ctx.patient1, poliId, ids.doc, umumPayer]),
      /sudah terdaftar/,
    );
  });

  it("requires member number for BPJS", async () => {
    const extra = await one(
      ids.reg,
      `insert into patients (full_name, birth_date, sex, address) values ('Tanpa Kartu', '1999-02-02', 'L', 'x') returning id`,
    );
    await expectError(
      asUser(db, ids.reg, "select * from register_visit($1, $2, $3, $4)", [extra.id, poliId, ids.doc, bpjsPayer]),
      /Nomor kartu penjamin wajib/,
    );
    ctx.patient3 = extra.id;
  });

  it("enforces doctor quota", async () => {
    await one(ids.reg, "select * from register_visit($1, $2, $3, $4)", [ctx.patient3, poliId, ids.doc, umumPayer]);
    const more = await one(
      ids.reg,
      `insert into patients (full_name, birth_date, sex, address) values ('Kuota Penuh', '1988-08-08', 'P', 'x') returning id`,
    );
    await expectError(
      asUser(db, ids.reg, "select * from register_visit($1, $2, $3, $4)", [more.id, poliId, ids.doc, umumPayer]),
      /Kuota dokter/,
    );
  });

  it("blocks non registration roles from registering", async () => {
    await expectError(
      asUser(db, ids.nurse, "select * from register_visit($1, $2, $3, $4)", [ctx.patient1, poliId, ids.doc, umumPayer]),
      /Akses ditolak/,
    );
  });

  it("cancels a visit and voids its invoice", async () => {
    const cancelled = await one(ids.reg, "select * from update_visit_status($1, 'batal', 'Pasien pulang')", [ctx.patient3 ? (await db.query<{ id: string }>("select id from visits where patient_id = $1", [ctx.patient3])).rows[0].id : ""]);
    expect(cancelled.status).toBe("batal");
    const invoice = await one(ids.cash, "select status from invoices where visit_id = $1", [cancelled.id]);
    expect(invoice.status).toBe("batal");
  });
});

describe("examination flow", () => {
  it("prevents exam before call and vitals", async () => {
    await expectError(asUser(db, ids.nurse, "select * from ensure_encounter($1)", [ctx.visit1]), /belum dipanggil/);
    await one(ids.nurse, "select * from update_visit_status($1, 'dipanggil')", [ctx.visit1]);
    const enc = await one(ids.nurse, "select * from ensure_encounter($1)", [ctx.visit1]);
    ctx.enc1 = enc.id;
    await expectError(asUser(db, ids.doc, "select * from update_visit_status($1, 'diperiksa')", [ctx.visit1]), /Tanda vital belum/);
  });

  it("lets nurse record vitals but not SOAP", async () => {
    const row = await one(
      ids.nurse,
      `update encounters set systolic = 150, diastolic = 95, heart_rate = 88, temperature = 38.2,
         spo2 = 97, weight_kg = 60, height_cm = 160 where id = $1 returning bmi, vitals_recorded_at, nurse_id`,
      [ctx.enc1],
    );
    expect(Number(row.bmi)).toBe(23.4);
    expect(row.vitals_recorded_at).toBeTruthy();
    expect(row.nurse_id).toBe(ids.nurse);
    await expectError(asUser(db, ids.nurse, "update encounters set assessment = 'x' where id = $1", [ctx.enc1]), /hanya dapat mengisi tanda vital/);
  });

  it("rejects out of range vitals", async () => {
    await expectError(asUser(db, ids.nurse, "update encounters set spo2 = 120 where id = $1", [ctx.enc1]), /check constraint/i);
  });

  it("blocks a different doctor and starts exam for the right one", async () => {
    await expectError(asUser(db, ids.doc2, "select * from update_visit_status($1, 'diperiksa')", [ctx.visit1]), /dokter lain/);
    const started = await one(ids.doc, "select * from update_visit_status($1, 'diperiksa')", [ctx.visit1]);
    expect(started.status).toBe("diperiksa");
  });

  it("cannot finalize without diagnosis", async () => {
    await one(ids.doc, "update encounters set subjective = 'Demam', assessment = 'Infeksi virus' where id = $1 returning id", [ctx.enc1]);
    await expectError(asUser(db, ids.doc, "select * from finalize_encounter($1)", [ctx.enc1]), /Diagnosis utama/);
  });

  it("adds diagnosis, procedure, prescription and lab order", async () => {
    await one(ids.doc, "insert into encounter_diagnoses (encounter_id, icd10_code, is_primary) values ($1, 'B34.9', true) returning id", [ctx.enc1]);
    await expectError(
      asUser(db, ids.doc, "insert into encounter_diagnoses (encounter_id, icd10_code, is_primary) values ($1, 'J06.9', true)", [ctx.enc1]),
      /duplicate key|unique/i,
    );
    const service = await one(ids.doc, "select id from services where code = 'TDK-006'");
    await one(ids.doc, "insert into encounter_procedures (encounter_id, service_id, quantity) values ($1, $2, 1) returning id", [ctx.enc1, service.id]);

    const rx = await one(
      ids.doc,
      `insert into prescriptions (encounter_id, visit_id, patient_id, doctor_id)
       values ($1, $2, $3, $4) returning id`,
      [ctx.enc1, ctx.visit1, ctx.patient1, ids.doc],
    );
    ctx.rx1 = rx.id;
    const paracetamol = await one(ids.doc, "select id from medicines where code = 'OBT-001'");
    ctx.paracetamol = paracetamol.id;
    const item = await one(
      ids.doc,
      "insert into prescription_items (prescription_id, medicine_id, quantity, dosage) values ($1, $2, 10, '3 x 1 sesudah makan') returning unit_price",
      [ctx.rx1, ctx.paracetamol],
    );
    expect(Number(item.unit_price)).toBe(1000);

    const tests = await asUser<{ id: string }>(db, ids.doc, "select id from lab_tests where code in ('HEM-HB','HEM-LEU','IMU-NS1') order by code");
    const order = await one(ids.doc, "select * from create_lab_order($1, $2::uuid[], 'Curiga DBD')", [ctx.enc1, tests.map((t) => t.id)]);
    ctx.lab1 = order.id;
    const invoice = await one(ids.cash, "select subtotal from invoices where visit_id = $1", [ctx.visit1]);
    expect(Number(invoice.subtotal)).toBe(75000 + 35000 + 25000 + 25000 + 150000);
  });

  it("keeps the prescription hidden from the pharmacy queue until finalization", async () => {
    const before = await one(ids.pharm, "select released_at from prescriptions where id = $1", [ctx.rx1]);
    expect(before.released_at).toBeNull();
    const clinical = await asUser(db, ids.pharm, "select id from encounters where id = $1", [ctx.enc1]);
    expect(clinical).toHaveLength(0);
  });

  it("finalizes the encounter and locks it", async () => {
    const final = await one(ids.doc, "select * from finalize_encounter($1)", [ctx.enc1]);
    expect(final.status).toBe("final");
    const released = await one(ids.pharm, "select released_at from prescriptions where id = $1", [ctx.rx1]);
    expect(released.released_at).not.toBeNull();
    const visit = await one(ids.reg, "select status, finished_at from visits where id = $1", [ctx.visit1]);
    expect(visit.status).toBe("selesai");
    await expectError(asUser(db, ids.doc, "update encounters set plan = 'ubah' where id = $1", [ctx.enc1]), /difinalisasi/);
    await expectError(asUser(db, ids.doc, "delete from encounter_procedures where encounter_id = $1", [ctx.enc1]), /difinalisasi/);
  });
});

describe("pharmacy", () => {
  it("fails when stock is insufficient", async () => {
    await expectError(asUser(db, ids.pharm, "select * from dispense_prescription($1)", [ctx.rx1]), /Stok Paracetamol tidak cukup/);
  });

  it("adds stock then dispenses with ledger and billing", async () => {
    const stocked = await one(ids.pharm, "select * from adjust_stock($1, 'masuk', 50, 'Penerimaan awal')", [ctx.paracetamol]);
    expect(stocked.stock).toBe(50);
    await expectError(asUser(db, ids.nurse, "select * from adjust_stock($1, 'masuk', 5)", [ctx.paracetamol]), /Akses ditolak/);
    const rx = await one(ids.pharm, "select * from dispense_prescription($1)", [ctx.rx1]);
    expect(rx.status).toBe("diserahkan");
    const med = await one(ids.pharm, "select stock from medicines where id = $1", [ctx.paracetamol]);
    expect(med.stock).toBe(40);
    const moves = await asUser(db, ids.pharm, "select quantity, balance_after from stock_movements where medicine_id = $1 order by created_at, quantity", [ctx.paracetamol]);
    expect(moves.map((m: any) => m.quantity).sort((a: number, b: number) => a - b)).toEqual([-10, 50]);
    const invoice = await one(ids.cash, "select subtotal from invoices where visit_id = $1", [ctx.visit1]);
    expect(Number(invoice.subtotal)).toBe(75000 + 35000 + 25000 + 25000 + 150000 + 10000);
  });

  it("does not dispense twice or allow negative stock adjustments", async () => {
    await expectError(asUser(db, ids.pharm, "select * from dispense_prescription($1)", [ctx.rx1]), /tidak dapat diserahkan/);
    await expectError(asUser(db, ids.pharm, "select * from adjust_stock($1, 'penyesuaian', -999)", [ctx.paracetamol]), /tidak boleh negatif/);
  });
});

describe("laboratory", () => {
  it("flags results against reference ranges", async () => {
    const items = await asUser<{ id: string; code: string }>(
      db, ids.lab,
      `select i.id, t.code from lab_order_items i join lab_tests t on t.id = i.lab_test_id where i.lab_order_id = $1 order by t.code`,
      [ctx.lab1],
    );
    const byCode = Object.fromEntries(items.map((i) => [i.code, i.id]));
    const hb = await one(ids.lab, "select * from save_lab_result($1, '9,5', 9.5)", [byCode["HEM-HB"]]);
    expect(hb.flag).toBe("rendah");
    const leu = await one(ids.lab, "select * from save_lab_result($1, '12500', 12500)", [byCode["HEM-LEU"]]);
    expect(leu.flag).toBe("tinggi");
    await expectError(asUser(db, ids.lab, "select * from complete_lab_order($1)", [ctx.lab1]), /Seluruh hasil/);
    const ns1 = await one(ids.lab, "select * from save_lab_result($1, 'Positif')", [byCode["IMU-NS1"]]);
    expect(ns1.flag).toBeNull();
    const order = await one(ids.lab, "select * from complete_lab_order($1)", [ctx.lab1]);
    expect(order.status).toBe("selesai");
    expect(order.verified_by).toBe(ids.lab);
  });

  it("blocks doctors from entering results", async () => {
    await expectError(asUser(db, ids.doc, "select * from save_lab_result(gen_random_uuid(), 'x')"), /Akses ditolak/);
  });
});

describe("billing", () => {
  it("applies discount only with reason and valid amount", async () => {
    const invoice = await one(ids.cash, "select id, subtotal from invoices where visit_id = $1", [ctx.visit1]);
    ctx.invoice1 = invoice.id;
    await expectError(asUser(db, ids.cash, "select * from set_invoice_discount($1, 10000)", [ctx.invoice1]), /Alasan diskon/);
    await expectError(asUser(db, ids.cash, "select * from set_invoice_discount($1, 99999999, 'x')", [ctx.invoice1]), /melebihi/);
    const updated = await one(ids.cash, "select * from set_invoice_discount($1, 10000, 'Pegawai')", [ctx.invoice1]);
    expect(Number(updated.total_due)).toBe(Number(invoice.subtotal) - 10000);
  });

  it("requires reference for non cash and rejects overpayment", async () => {
    await expectError(asUser(db, ids.cash, "select * from record_payment($1, 50000, 'qris')", [ctx.invoice1]), /Nomor referensi/);
    await expectError(asUser(db, ids.cash, "select * from record_payment($1, 99999999, 'tunai')", [ctx.invoice1]), /melebihi sisa/);
    await expectError(asUser(db, ids.doc, "select * from record_payment($1, 1000, 'tunai')", [ctx.invoice1]), /Akses ditolak/);
  });

  it("supports partial then full payment", async () => {
    await one(ids.cash, "select * from record_payment($1, 100000, 'tunai')", [ctx.invoice1]);
    let invoice = await one(ids.cash, "select * from invoices where id = $1", [ctx.invoice1]);
    expect(invoice.status).toBe("sebagian");
    const remaining = Number(invoice.total_due) - Number(invoice.paid_amount);
    await one(ids.cash, "select * from record_payment($1, $2, 'transfer', 'TRX-001')", [ctx.invoice1, remaining]);
    invoice = await one(ids.cash, "select * from invoices where id = $1", [ctx.invoice1]);
    expect(invoice.status).toBe("lunas");
    await expectError(asUser(db, ids.cash, "select * from record_payment($1, 1000, 'tunai')", [ctx.invoice1]), /sudah lunas/);
  });

  it("covers BPJS visits fully", async () => {
    await one(ids.nurse, "select * from update_visit_status($1, 'dipanggil')", [ctx.visit2]);
    const enc = await one(ids.nurse, "select * from ensure_encounter($1)", [ctx.visit2]);
    await one(ids.nurse, "update encounters set systolic = 130, diastolic = 85, weight_kg = 70, height_cm = 170 where id = $1 returning id", [enc.id]);
    await one(ids.doc, "select * from update_visit_status($1, 'diperiksa')", [ctx.visit2]);
    await one(ids.doc, "update encounters set assessment = 'Hipertensi terkontrol' where id = $1 returning id", [enc.id]);
    await one(ids.doc, "insert into encounter_diagnoses (encounter_id, icd10_code, is_primary) values ($1, 'I10', true) returning id", [enc.id]);
    await one(ids.doc, "select * from finalize_encounter($1)", [enc.id]);
    const invoice = await one(ids.cash, "select * from invoices where visit_id = $1", [ctx.visit2]);
    expect(Number(invoice.covered_amount)).toBe(75000);
    expect(Number(invoice.total_due)).toBe(0);
    expect(invoice.status).toBe("lunas");
  });

  it("blocks payment while prescription is pending", async () => {
    const patient = await one(ids.reg, `insert into patients (full_name, birth_date, sex, address) values ('Resep Tertunda', '1995-03-03', 'P', 'x') returning id`);
    const visit = await one(ids.reg, "select * from register_visit($1, $2, $3, $4)", [patient.id, poliId, ids.doc2, umumPayer]);
    await one(ids.nurse, "select * from update_visit_status($1, 'dipanggil')", [visit.id]);
    const enc = await one(ids.nurse, "select * from ensure_encounter($1)", [visit.id]);
    await one(ids.nurse, "update encounters set systolic = 120, diastolic = 80 where id = $1 returning id", [enc.id]);
    await one(ids.doc2, "select * from update_visit_status($1, 'diperiksa')", [visit.id]);
    await one(ids.doc2, "update encounters set assessment = 'ISPA' where id = $1 returning id", [enc.id]);
    await one(ids.doc2, "insert into encounter_diagnoses (encounter_id, icd10_code, is_primary) values ($1, 'J06.9', true) returning id", [enc.id]);
    const rx = await one(ids.doc2, "insert into prescriptions (encounter_id, visit_id, patient_id, doctor_id) values ($1, $2, $3, $4) returning id", [enc.id, visit.id, patient.id, ids.doc2]);
    await one(ids.doc2, "insert into prescription_items (prescription_id, medicine_id, quantity, dosage) values ($1, $2, 5, '3 x 1') returning id", [rx.id, ctx.paracetamol]);
    await one(ids.doc2, "select * from finalize_encounter($1)", [enc.id]);
    const invoice = await one(ids.cash, "select id from invoices where visit_id = $1", [visit.id]);
    await expectError(asUser(db, ids.cash, "select * from record_payment($1, 1000, 'tunai')", [invoice.id]), /Resep belum diserahkan/);
    const blockers = await one<{ invoice_blockers: any }>(ids.cash, "select invoice_blockers($1)", [invoice.id]);
    expect(blockers.invoice_blockers.pending_prescriptions).toBe(1);
    expect(blockers.invoice_blockers.visit_status).toBe("selesai");
    await expectError(asUser(db, ids.doc, "select invoice_blockers($1)", [invoice.id]), /Akses ditolak/);
  });
});

describe("reports and audit", () => {
  it("summarizes dashboard and report data", async () => {
    const stats = await one<{ dashboard_stats: any }>(ids.cash, "select dashboard_stats()");
    expect(stats.dashboard_stats.visits_today).toBeGreaterThanOrEqual(3);
    expect(Number(stats.dashboard_stats.revenue_today)).toBeGreaterThan(0);
    const doctorStats = await one<{ dashboard_stats: any }>(ids.doc, "select dashboard_stats()");
    expect(doctorStats.dashboard_stats.revenue_today).toBeUndefined();
    const report = await one<{ report_summary: any }>(ids.admin, "select report_summary(current_date - 1, current_date + 1)");
    expect(report.report_summary.visits_total).toBeGreaterThanOrEqual(3);
    expect(report.report_summary.top_diagnoses.length).toBeGreaterThan(0);
    await expectError(asUser(db, ids.doc, "select report_summary(current_date, current_date)"), /Akses ditolak/);
  });

  it("records audit trail for payments", async () => {
    const logs = await asUser(db, ids.admin, "select * from audit_logs where table_name = 'payments' and action = 'INSERT'");
    expect(logs.length).toBe(2);
  });
});
