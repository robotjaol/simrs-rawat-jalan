// Generate docs/ERD.md from the real migrations (applied to an in-memory Postgres)
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const harness = readFileSync("tests/db/harness.ts", "utf8");
const prelude = harness.match(/const PRELUDE = `([\s\S]*?)`;/)[1];
const db = new PGlite();
await db.exec(prelude);
for (const file of readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort()) {
  await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
}

const { rows: columns } = await db.query(`
  select c.table_name, c.column_name, c.data_type, c.udt_name, c.is_nullable, c.ordinal_position
  from information_schema.columns c
  join information_schema.tables t on t.table_name = c.table_name and t.table_schema = c.table_schema
  where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
  order by c.table_name, c.ordinal_position`);
const { rows: keys } = await db.query(`
  select c.conrelid::regclass::text as tbl, a.attname as col, c.contype,
         c.confrelid::regclass::text as ref, c.conname
  from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
  where c.connamespace = 'public'::regnamespace and c.contype in ('p','f','u')`);
const { rows: indexes } = await db.query(`
  select tablename, indexname, indexdef from pg_indexes where schemaname = 'public' and indexname not like '%_pkey' order by tablename, indexname`);
const { rows: policies } = await db.query(`select tablename, count(*)::int as n from pg_policies where schemaname='public' group by 1 order by 1`);

const clean = (t) => t.replace(/^public\./, "");
const tables = [...new Set(columns.map((c) => c.table_name))];
const pk = new Set(keys.filter((k) => k.contype === "p").map((k) => `${clean(k.tbl)}.${k.col}`));
const fk = keys.filter((k) => k.contype === "f").map((k) => ({ from: clean(k.tbl), col: k.col, to: clean(k.ref) }));
const uq = new Set(keys.filter((k) => k.contype === "u").map((k) => `${clean(k.tbl)}.${k.col}`));
const typeOf = (c) => (c.data_type === "USER-DEFINED" ? c.udt_name : c.data_type === "ARRAY" ? `${c.udt_name.replace(/^_/, "")}[]` : c.data_type).replace(/ /g, "_").replace(/[(),]/g, "");

let md = `# ERD SIMRS Rawat Jalan\n\nDokumen ini dihasilkan otomatis oleh \`npm run docs:erd\` dari migrasi di \`supabase/migrations\`. Jangan diedit manual.\n\n`;
md += `Jumlah tabel: ${tables.length}. Jumlah relasi foreign key: ${fk.length}. Jumlah indeks selain primary key: ${indexes.length}.\n\n`;

const groups = {
  "Data master": ["polis", "payers", "services", "icd10_codes", "lab_tests", "medicines"],
  "Pengguna dan jadwal": ["profiles", "doctor_schedules"],
  "Pasien, kunjungan, dan antrean": ["patients", "patient_documents", "visits", "queue_counters"],
  "Rekam medis elektronik": ["encounters", "encounter_diagnoses", "encounter_procedures"],
  "Farmasi": ["prescriptions", "prescription_items", "stock_movements"],
  "Laboratorium": ["lab_orders", "lab_order_items", "lab_attachments"],
  "Billing": ["invoices", "invoice_items", "payments"],
  "Sistem": ["audit_logs", "doc_counters"],
};

function diagram(names) {
  let out = "```mermaid\nerDiagram\n";
  const set = new Set(names);
  for (const t of names) {
    out += `  ${t} {\n`;
    for (const c of columns.filter((x) => x.table_name === t)) {
      const tags = [pk.has(`${t}.${c.column_name}`) ? "PK" : null, fk.some((f) => f.from === t && f.col === c.column_name) ? "FK" : null, uq.has(`${t}.${c.column_name}`) ? "UK" : null].filter(Boolean).join(",");
      out += `    ${typeOf(c)} ${c.column_name}${tags ? " " + tags : ""}\n`;
    }
    out += "  }\n";
  }
  for (const f of fk) {
    if (set.has(f.from) && set.has(f.to) && f.from !== f.to) out += `  ${f.to} ||--o{ ${f.from} : "${f.col}"\n`;
  }
  return out + "```\n";
}

md += `## Diagram menyeluruh\n\nDiagram berikut hanya memuat tabel inti agar terbaca. Rincian kolom ada per kelompok di bawahnya.\n\n`;
const core = ["patients", "visits", "polis", "payers", "profiles", "encounters", "prescriptions", "lab_orders", "invoices", "payments"];
let overview = "```mermaid\nerDiagram\n";
for (const f of fk) if (core.includes(f.from) && core.includes(f.to) && f.from !== f.to) overview += `  ${f.to} ||--o{ ${f.from} : "${f.col}"\n`;
md += overview + "```\n\n";

for (const [title, names] of Object.entries(groups)) {
  md += `## ${title}\n\n${diagram(names)}\n`;
}

md += `## Kamus tabel\n\n| Tabel | Jumlah kolom | Kebijakan RLS | Indeks tambahan |\n|---|---|---|---|\n`;
for (const t of tables) {
  const n = columns.filter((c) => c.table_name === t).length;
  const p = policies.find((x) => x.tablename === t)?.n ?? 0;
  const i = indexes.filter((x) => x.tablename === t).map((x) => x.indexname).join(", ") || "-";
  md += `| ${t} | ${n} | ${p} | ${i} |\n`;
}
md += `\n## Daftar relasi\n\n| Dari | Kolom | Ke |\n|---|---|---|\n`;
for (const f of fk.sort((a, b) => a.from.localeCompare(b.from))) md += `| ${f.from} | ${f.col} | ${f.to} |\n`;
writeFileSync("docs/ERD.md", md);
console.log(`ERD ditulis: ${tables.length} tabel, ${fk.length} relasi, ${indexes.length} indeks`);
