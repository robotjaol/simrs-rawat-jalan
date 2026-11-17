# Arsitektur SIMRS Rawat Jalan

## 1. Keputusan utama dan alasannya

| ID | Keputusan | Alasan | Konsekuensi |
|---|---|---|---|
| ADR-01 | Aturan bisnis transaksional ditulis sebagai fungsi PostgreSQL (`SECURITY DEFINER`), dipanggil lewat RPC | Kuota, nomor antrean, stok, dan pembayaran harus atomik dan tidak boleh dilewati klien. Penguncian baris `FOR UPDATE` menghindari balapan | Logika bisnis ada di SQL. Diuji dengan PGlite tanpa server aplikasi |
| ADR-02 | Otorisasi tiga lapis: middleware, server action (`withAction`), RLS dan `require_role` | Menu yang disembunyikan bukan kontrol keamanan. Lapis terdalam (basis data) tetap menolak walau lapis atas dilewati | Perubahan peran harus diubah di tiga tempat, dijaga oleh test tabel akses |
| ADR-03 | Tabel klinis dan keuangan hanya dapat ditulis lewat fungsi, bukan INSERT langsung | `visits`, `invoices`, `payments`, `stock_movements` tidak punya kebijakan tulis untuk klien | Klien tidak dapat memalsukan nomor antrean, pembayaran, atau stok |
| ADR-04 | Harga disalin ke baris transaksi (tindakan, resep, lab, tagihan) | Perubahan tarif master tidak boleh mengubah tagihan lama | Kolom `unit_price` pada tabel transaksi |
| ADR-05 | Encounter dikunci oleh trigger setelah final | Integritas rekam medis. Penegakan di basis data, bukan hanya di UI | Koreksi pasca final memerlukan prosedur di luar aplikasi |
| ADR-06 | Server Actions dengan `useActionState`, bukan REST API terpisah | Mengurangi permukaan serangan dan boilerplate. Formulir bekerja dengan peningkatan progresif | Integrasi sistem eksternal nantinya memerlukan route handler tambahan |
| ADR-07 | `service_role` hanya dipakai di `lib/supabase/admin.ts` (`server-only`) untuk mengelola akun Auth | Pembuatan pengguna memerlukan Auth Admin API. Semua hal lain memakai sesi pengguna sehingga RLS berlaku | Kebocoran kunci ini setara akses penuh, harus diperlakukan sebagai rahasia |
| ADR-08 | Hari kerja dihitung di basis data dengan `Asia/Jakarta` (`private.app_today()`) | Server aplikasi dan basis data dapat berbeda zona waktu, nomor antrean harus mulai ulang tepat tengah malam WIB | Zona waktu dikunci pada satu fungsi |
| ADR-09 | Audit lewat trigger, bukan kode aplikasi | Perubahan lewat jalur manapun tercatat. `actor_id` diambil dari `auth.uid()` | Tabel audit membesar, perlu kebijakan arsip |
| ADR-10 | Layar antrean publik memakai fungsi `queue_display()` yang hanya mengembalikan kode antrean | Anon tidak diberi hak tabel sama sekali. Tidak ada data pribadi di layar publik | Polling 5 detik, bukan realtime |

## 2. Komponen

```mermaid
flowchart LR
  B[Peramban] -->|HTTPS| M[Middleware sesi]
  M --> P[Server Components dan halaman]
  B -->|form action| A[Server Actions withAction]
  P -->|kueri sesi pengguna| S[(Supabase PostgREST)]
  A -->|RPC dan kueri sesi pengguna| S
  A -->|service role, hanya admin pengguna| AU[Supabase Auth Admin]
  S --> DB[(PostgreSQL: RLS, fungsi, trigger)]
  S --> ST[(Storage: bucket privat)]
  B -->|polling 5 detik, tanpa login| Q[queue_display]
  Q --> DB
```

Lapisan:

| Lapisan | Lokasi | Tanggung jawab |
|---|---|---|
| Presentasi | `app/(app)/**/page.tsx`, `components/` | Server Components membaca data, Client Components hanya untuk interaksi (formulir, dialog, papan antrean) |
| Aksi | `app/actions/*.ts` | Validasi zod, pemeriksaan peran, pemanggilan RPC, terjemahan galat basis data ke pesan Indonesia, `revalidatePath` |
| Domain | `lib/` | Skema validasi, format, aturan klinis, pencocokan alergi, tabel peran |
| Data | `supabase/migrations/` | Skema, batasan, indeks, fungsi, RLS, penyimpanan |

## 3. Alur data utama

```mermaid
sequenceDiagram
  participant R as Registrasi
  participant N as Perawat
  participant D as Dokter
  participant F as Apoteker
  participant L as Analis lab
  participant K as Kasir
  R->>R: register_visit (kuota, antrean, tagihan konsultasi)
  N->>N: update_visit_status dipanggil
  N->>N: simpan tanda vital
  D->>D: mulai periksa, SOAP, diagnosis, tindakan
  D->>F: resep (cek alergi)
  D->>L: order lab
  D->>D: finalize_encounter (kunci, kunjungan selesai)
  L->>L: save_lab_result, complete_lab_order (tagihan bertambah)
  F->>F: dispense_prescription (stok turun, tagihan bertambah)
  K->>K: invoice_blockers kosong, record_payment
```

## 4. Model keamanan

Catatan kinerja RLS: `private.has_role()` dan `private.my_role()` bersifat `SECURITY DEFINER` sehingga tidak dapat di-inline dan dievaluasi per baris. Setiap kebijakan memanggilnya dalam bentuk `(select private.has_role(...))` agar dievaluasi sekali per kueri (migrasi 007). Kebijakan baru wajib mengikuti bentuk ini. Pada 39.108 baris audit, perbedaannya 1,7 detik menjadi 11 ms untuk 2.000 baris.

| Ancaman | Kontrol | Lokasi |
|---|---|---|
| Akses tanpa login | Middleware mengalihkan, anon tanpa hak tabel | `lib/supabase/middleware.ts`, migrasi 003 |
| Eskalasi peran (peran pasif memanggil RPC) | `private.require_role(...)` pada setiap fungsi | migrasi 002 |
| Pemalsuan nilai klien (harga, stok, nomor) | Nilai dihitung di fungsi, bukan diterima dari klien | migrasi 002 |
| Injeksi filter PostgREST lewat kolom cari | `safeSearch` membuang `, ( ) % * \` | `lib/search.ts`, diuji unit |
| Injeksi formula CSV | Awalan apostrof untuk `= + - @ tab CR` | `lib/csv.ts`, diuji unit |
| Unggah berkas berbahaya | Bucket privat, 5 MB, MIME dibatasi di bucket dan di aksi | migrasi 003, `app/actions/lab.ts`, `patients.ts` |
| Kebocoran kunci layanan | Modul `server-only`, tanpa awalan `NEXT_PUBLIC` | `lib/supabase/admin.ts` |
| Clickjacking dan sniffing | `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` | `next.config.ts` |
| Penyangkalan tindakan | Audit trigger dengan `actor_id` | migrasi 002 |
| Kebocoran data klinis ke peran penunjang | Apoteker tidak membaca `encounters` (SOAP, tanda vital). Status "sudah dilepas" disalin ke `prescriptions.released_at` oleh trigger | migrasi 006 |
| Pendaftaran akun liar | `enable_signup = false` pada config. Akun tanpa profil tidak punya peran sehingga RLS menolak semuanya | `supabase/config.toml` |

Pemetaan kasar ke ISO/IEC 27001:2022 Annex A (sebagai acuan, bukan sertifikasi): A.5.15 kontrol akses, A.8.2 hak istimewa, A.8.5 autentikasi aman, A.8.15 pencatatan, A.8.24 kriptografi (ditangani Supabase: TLS dan enkripsi at-rest), A.8.28 pengkodean aman.

Belum ada: CSP, pembatasan laju di aplikasi, MFA, rotasi sesi paksa saat ganti peran. Lihat `docs/SRS.md` bagian 8.

## 5. Struktur repositori

```
app/                 rute (App Router), grup (app) untuk halaman bersesi
  actions/           Server Actions per domain
components/          UI dasar, formulir, fitur
lib/                 domain, validasi, klien Supabase
supabase/migrations/ tujuh migrasi berurutan
tests/db             uji alur bisnis di PostgreSQL (PGlite)
tests/unit           uji fungsi murni dan kecocokan embed dengan skema
scripts/             create-admin, seed-demo, gen-erd, copy-standalone-assets
scripts/preview/     pratinjau lokal: PostgreSQL + PostgREST + Auth tiruan + data sintetis
docs/                SRS, ERD, arsitektur, pengujian, UX
```

## 6. Migrasi

| Berkas | Isi |
|---|---|
| `...0001_schema.sql` | Enum, tabel, batasan, indeks, urutan nomor RM, trigger `updated_at` |
| `...0002_functions.sql` | Fungsi bisnis, trigger penjaga, audit, hak eksekusi |
| `...0003_rls_storage.sql` | RLS per tabel, pencabutan hak anon, bucket dan kebijakan storage |
| `...0004_reference_data.sql` | Data contoh: poli, penjamin, layanan, ICD-10, tes lab, obat. Idempotent |
| `...0005_invoice_blockers.sql` | Fungsi penghalang pembayaran untuk kasir tanpa membuka data klinis |

Migrasi tidak boleh diedit setelah diterapkan di lingkungan bersama. Perubahan berikutnya ditambahkan sebagai berkas baru berawalan cap waktu lebih besar.
