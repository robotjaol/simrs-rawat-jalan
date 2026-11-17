// Take the screenshots used in docs/screenshots. Needs the preview stack running (see scripts/preview/README.md),
// the "playwright" package, and psql with PGHOST/PGPORT/PGUSER set for the preview database.
//   OUT=docs/screenshots-raw node scripts/preview/capture.cjs
const { chromium } = require("playwright");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");

const BASE = process.env.APP_URL || "http://127.0.0.1:3200";
const PASSWORD = process.env.PREVIEW_PASSWORD || "Preview-2026!";
const OUT = process.env.OUT || "docs/screenshots-raw";
const DB = process.env.PREVIEW_DB || "simrs";

function sql(query) {
  return execFileSync("psql", ["-d", DB, "-Atc", query], { encoding: "utf8" }).trim();
}

// pick records that show the richest state for each page
const ids = {
  patient: sql("select patient_id from visits group by 1 order by count(*) desc limit 1"),
  finishedVisit: sql("select v.id from visits v join encounters e on e.visit_id = v.id join prescriptions p on p.visit_id = v.id join lab_orders l on l.visit_id = v.id where e.status = 'final' and l.status = 'selesai' and p.status = 'diserahkan' order by v.created_at desc limit 1"),
  rx: sql("select id from prescriptions where status = 'menunggu' and released_at is not null order by created_at limit 1"),
  lab: sql("select id from lab_orders where status = 'diproses' order by created_at limit 1"),
  invoice: sql("select id from invoices where status = 'lunas' and paid_amount > 0 order by created_at desc limit 1"),
  medicine: sql("select id from medicines order by stock limit 1"),
};
const doctorOf = sql(`select u.email from visits v join auth.users u on u.id = v.doctor_id where v.id = '${ids.finishedVisit}'`);

const plan = [
  ["admin@simrs.test", [["dashboard", "/dashboard"], ["laporan", "/laporan"], ["audit", "/admin/audit"]]],
  ["registrasi@simrs.test", [["registrasi", `/registrasi/${ids.patient}`], ["antrean", "/antrean"], ["pasien", `/pasien/${ids.patient}`]]],
  [doctorOf, [["rekam-medis", `/pemeriksaan/${ids.finishedVisit}`, { height: 2300 }]]],
  ["apoteker@simrs.test", [["farmasi-list", "/farmasi"], ["farmasi-detail", `/farmasi/${ids.rx}`], ["stok", "/farmasi/stok"]]],
  ["lab@simrs.test", [["laboratorium", `/laboratorium/${ids.lab}`]]],
  ["kasir@simrs.test", [["billing", `/billing/${ids.invoice}`], ["kwitansi", `/billing/${ids.invoice}/kwitansi`]]],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const [email, pages] of plan) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${BASE}/login`);
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', PASSWORD);
    await Promise.all([page.waitForURL(/dashboard|pemeriksaan|registrasi|farmasi|laboratorium|billing|antrean/), page.click('button[type="submit"]')]);
    for (const [name, path, options] of pages) {
      await page.setViewportSize({ width: 1440, height: options?.height ?? 900 });
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      await page.screenshot({ path: `${OUT}/${name}.png` });
      console.log("ok", name);
    }
    await context.close();
  }
  const anonymous = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await anonymous.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await anonymous.screenshot({ path: `${OUT}/login.png` });
  await anonymous.goto(`${BASE}/antrean/display`, { waitUntil: "networkidle" });
  await anonymous.waitForTimeout(800);
  await anonymous.screenshot({ path: `${OUT}/layar-antrean.png` });
  await browser.close();
})();
