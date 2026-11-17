# Pratinjau lokal dengan data berskala besar

Folder ini menjalankan seluruh aplikasi tanpa proyek Supabase, di atas PostgreSQL dan PostgREST asli, dengan data sintetis yang cukup besar untuk melihat kondisi rumah sakit yang sibuk. Ini alat untuk melihat dan menguji, bukan untuk produksi.

## Isi dan batasan

| Komponen | Asli atau tiruan | Catatan |
|---|---|---|
| PostgreSQL 16 | Asli | Seluruh migrasi proyek diterapkan apa adanya |
| PostgREST 12 | Asli | Menegakkan RLS memakai JWT, sama seperti Supabase |
| Auth (GoTrue) | Tiruan | `gateway.mjs` menerbitkan JWT HS256 untuk 19 akun contoh. Pembuatan pengguna lewat Auth Admin API tidak berfungsi (501) |
| Storage | Tidak dijalankan | Unggah dokumen pasien dan berkas lab tidak dapat dicoba |
| Data | Sintetis | 480 pasien, sekitar 1.400 kunjungan selama 30 hari, 62 kunjungan hari ini dalam berbagai status |

## Prasyarat

PostgreSQL 16 dengan `psql` dan akses superuser, [PostgREST 12](https://github.com/PostgREST/postgrest/releases) (satu berkas biner), Node.js 20 atau lebih baru. Untuk tangkapan layar: `npm install --no-save playwright` lalu `npx playwright install chromium`.

## Langkah

Semua perintah dari akar proyek. Contoh memakai PostgreSQL yang mendengarkan di soket `/tmp` port 54329. Sesuaikan dengan instalasi Anda.

1. Bangun basis data (sekitar 1 menit untuk 30 hari, tanpa argumen memakai basis data `simrs`):

   ```bash
   export PGHOST=/tmp PGPORT=54329 PGUSER=postgres
   npm run preview:db
   ```

   Variabel opsional: `PREVIEW_DB` (nama basis data), `PREVIEW_DAYS` (jumlah hari riwayat, bawaan 30). Skrip menghapus dan membuat ulang basis data tersebut.

2. Jalankan PostgREST dengan `postgrest.conf.example` (salin dan sesuaikan `db-uri`):

   ```bash
   postgrest scripts/preview/postgrest.conf.example
   ```

3. Jalankan gateway. Ia mencetak `ANON_KEY` pada baris terakhir, catat nilainya:

   ```bash
   JWT_SECRET="preview-only-secret-preview-only-secret-0123" npm run preview:gateway
   ```

   `JWT_SECRET` harus sama dengan `jwt-secret` pada konfigurasi PostgREST. Variabel lain: `GATEWAY_PORT` (54321), `PGRST_URL` (`http://127.0.0.1:3001`), `PREVIEW_PASSWORD` (`Preview-2026!`).

4. Bangun dan jalankan aplikasi. Variabel `NEXT_PUBLIC_*` tertanam saat build, jadi build harus memakai nilai pratinjau:

   ```bash
   export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
   export NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY dari langkah 3>
   export SUPABASE_SERVICE_ROLE_KEY=tidak-dipakai
   export NEXT_PUBLIC_APP_URL=http://127.0.0.1:3200
   npm run build
   PORT=3200 HOSTNAME=127.0.0.1 npm start
   ```

5. Buka `http://127.0.0.1:3200` dan masuk dengan akun di bawah. Kata sandi semuanya `Preview-2026!`.

## Akun contoh

| Peran | Email |
|---|---|
| Administrator | `admin@simrs.test` |
| Registrasi | `registrasi@simrs.test`, `registrasi2@simrs.test` |
| Perawat | `perawat@simrs.test`, `perawat2@simrs.test`, `perawat3@simrs.test` |
| Dokter | `dr.umum@simrs.test`, `dr.umum2@simrs.test`, `dr.anak@simrs.test`, `dr.anak2@simrs.test`, `dr.dalam@simrs.test`, `dr.obgyn@simrs.test`, `dr.gigi@simrs.test` |
| Apoteker | `apoteker@simrs.test`, `apoteker2@simrs.test` |
| Analis lab | `lab@simrs.test`, `lab2@simrs.test` |
| Kasir | `kasir@simrs.test`, `kasir2@simrs.test` |

## Mengambil ulang tangkapan layar

```bash
OUT=docs/screenshots-raw node scripts/preview/capture.cjs
```

Skrip memilih sendiri kunjungan, resep, order lab, dan tagihan yang paling lengkap lewat `psql`, lalu masuk per peran dan memotret halaman utama. Hasil mentah perlu dipangkas dan dikompresi sebelum masuk `docs/screenshots`.

## Isi folder

| Berkas | Fungsi |
|---|---|
| `prelude.sql` | Peran `anon`, `authenticated`, `service_role`, `authenticator`, tabel `auth.users`, `auth.uid()`, dan skema `storage` minimal |
| `seed-preview.sql` | Akun, profil, jadwal dokter, katalog diagnosis, 480 pasien, dan fungsi pembangkit kunjungan. Pembangkit memanggil fungsi bisnis asli (`register_visit`, `finalize_encounter`, `dispense_prescription`, `record_payment`, dan seterusnya) sebagai pengguna yang sesuai, sehingga RLS, nomor dokumen, dan audit terbentuk seperti pemakaian nyata |
| `seed-preview-init.sql`, `seed-preview-final.sql` | Stok awal, penyesuaian tanggal dan stok akhir, pemulihan `private.app_today()`, `analyze` |
| `setup-db.sh` | Menjalankan semua di atas berurutan |
| `gateway.mjs` | Auth tiruan dan proksi ke PostgREST, termasuk CORS |
| `postgrest.conf.example` | Contoh konfigurasi PostgREST |
| `capture.cjs` | Pengambil tangkapan layar |

## Catatan teknis

- Riwayat dibangkitkan dengan memajukan jam bisnis (`private.app_today()` dialihkan sementara ke tanggal tertentu), lalu cap waktu baris digeser. Setelah selesai, fungsi dikembalikan ke aslinya. Karena itu kolom `created_at` historis tidak menunjukkan urutan eksekusi sebenarnya.
- Basis data hasil bangun memuat akun uji dengan kata sandi yang diketahui publik. Jangan diarahkan ke jaringan yang dapat dijangkau pihak lain.
