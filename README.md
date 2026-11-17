# SIMRS Rawat Jalan

Sistem informasi manajemen rumah sakit untuk layanan rawat jalan. Enam modul sesuai README sumber: registrasi pasien, manajemen antrean, rekam medis elektronik (EMR), layanan farmasi, layanan laboratorium, serta billing dan pembayaran. Ditambah administrasi pengguna, data master, jadwal dokter, laporan, dan jejak audit.

Tumpukan teknologi: Next.js 15 (App Router, Server Actions), React 19, TypeScript 5.9, Tailwind CSS 4, Supabase (PostgreSQL, Auth, Storage), zod. Aturan bisnis yang harus atomik berada di fungsi PostgreSQL, hak akses ditegakkan oleh RLS.

## Status

Teruji: skema, fungsi bisnis, dan RLS (34 test pada PostgreSQL), fungsi murni (34 test), kecocokan seluruh kueri relasi dengan skema (1 test), tipe statis, lint, build produksi. Selain itu seluruh aplikasi dijalankan end to end pada PostgreSQL 16 dan PostgREST 12 sungguhan dengan 1.429 kunjungan sintetis (lihat Pratinjau di bawah). Proses itu menemukan dan memperbaiki empat cacat aplikasi yang tidak tertangkap test otomatis, rinciannya ada di [docs/TESTING.md](docs/TESTING.md) bagian 4.

Belum teruji: operasi terhadap proyek Supabase sungguhan (GoTrue Auth dan Storage; pada pratinjau Auth ditiru, Storage tidak dijalankan), kinerja pada data di atas 40 ribu baris audit, audit aksesibilitas. Daftar lengkap ada di [docs/TESTING.md](docs/TESTING.md) bagian 5, uji manual pascadeploy pada bagian 7. Data referensi (tarif, obat, ICD-10) hanya contoh dan wajib ditinjau.

## Pratinjau

Tangkapan layar berikut diambil dari build produksi yang berjalan terhadap data contoh berskala besar: 30 hari operasional, 1.429 kunjungan, 480 pasien, 807 pembayaran, 62 kunjungan pada hari ini dalam berbagai status, 3 obat habis dan 8 menipis. Kondisi ini sengaja mewakili rumah sakit yang sedang sibuk, bukan kondisi kosong setelah instalasi.

Catatan keterbukaan: data seluruhnya sintetis. Backend pratinjau adalah PostgreSQL 16 dan PostgREST 12 asli dengan migrasi proyek ini, tetapi Auth ditiru oleh gateway kecil (`scripts/preview/gateway.mjs`) dan Storage tidak dijalankan. Tampilan di proyek Supabase nyata sama, karena aplikasi hanya berbicara lewat API PostgREST dan token JWT. Cara mengulangnya ada di [scripts/preview/README.md](scripts/preview/README.md).

### Layanan depan

| Dashboard | Registrasi kunjungan |
|---|---|
| ![Dashboard administrator](docs/screenshots/02-dashboard.png) | ![Registrasi kunjungan](docs/screenshots/03-registrasi-kunjungan.png) |
| Ringkasan hari ini: 58 kunjungan, 9 menunggu, 41 selesai, tagihan belum lunas, pendapatan | Peringatan alergi, sisa kuota dokter, nomor kartu wajib untuk asuransi, dan rincian tarif yang ditanggung |

| Antrean petugas | Layar antrean ruang tunggu |
|---|---|
| ![Antrean petugas](docs/screenshots/04-antrean-petugas.png) | ![Layar antrean](docs/screenshots/05-layar-antrean.png) |
| Antrean per poli dengan penanda alergi dan status | Layar publik tanpa login, diperbarui tiap 5 detik, dengan suara panggilan opsional |

### Klinis, penunjang, keuangan

![Rekam medis final](docs/screenshots/06-rekam-medis-final.png)

Rekam medis final: tanda vital, SOAP, diagnosis ICD-10, tindakan, resep yang sudah diserahkan, dan hasil laboratorium dengan penanda normal atau tinggi. Setelah difinalisasi seluruh isian terkunci.

| Resep farmasi | Stok obat |
|---|---|
| ![Resep farmasi](docs/screenshots/07-resep-farmasi.png) | ![Stok obat](docs/screenshots/08-stok-obat.png) |
| Peringatan stok kurang sebelum obat diserahkan | Status stok aman, menipis, habis, dengan buku stok |

| Laboratorium | Billing |
|---|---|
| ![Laboratorium](docs/screenshots/09-laboratorium.png) | ![Billing](docs/screenshots/10-billing.png) |
| Input hasil, rentang rujukan, penanda otomatis, verifikasi | Rincian tagihan, riwayat pembayaran bertahap, sisa tagihan |

| Kwitansi | Laporan |
|---|---|
| ![Kwitansi](docs/screenshots/11-kwitansi.png) | ![Laporan](docs/screenshots/12-laporan.png) |
| Siap cetak | Kunjungan per poli, pendapatan per metode bayar, 10 diagnosis terbanyak, ekspor CSV |

![Jejak audit](docs/screenshots/13-jejak-audit.png)

Jejak audit: setiap perubahan data penting tercatat dengan pelaku, waktu, dan nilai sebelum dan sesudah. Hanya administrator yang dapat membacanya.

### Tampilan ponsel

| Dashboard | Antrean | Data pasien |
|---|---|---|
| ![Dashboard ponsel](docs/screenshots/m01-dashboard.png) | ![Antrean ponsel](docs/screenshots/m02-antrean.png) | ![Data pasien ponsel](docs/screenshots/m03-data-pasien.png) |

Lebar 390 px, menu menjadi tombol, tabel lebar bergulir di dalam kartunya tanpa menggulirkan halaman.

### Kinerja pada data pratinjau

Waktu respons server (TTFB, median 8 muatan, Chromium lokal, satu mesin untuk aplikasi dan basis data):

| Halaman | Isi data | TTFB median |
|---|---|---|
| Dashboard | 1.429 kunjungan | 108 ms |
| Laporan 1 sampai 17 November | 780 kunjungan | 108 ms |
| Jejak audit | 39.108 baris | 110 ms |
| Daftar pasien | 480 pasien | 80 ms |
| Antrean hari ini | 62 kunjungan | 93 ms |
| Daftar tagihan | 1.429 tagihan | 103 ms |
| Rekam medis | 1.337 encounter | 100 ms |

Angka ini bukan jaminan kinerja produksi: tidak ada latensi jaringan ke Supabase Cloud, dan bebannya satu pengguna. Metode ukur untuk produksi ada di [docs/TESTING.md](docs/TESTING.md) bagian 6.

## Dokumen

| Dokumen | Isi |
|---|---|
| [docs/SRS.md](docs/SRS.md) | Kebutuhan fungsional dan nonfungsional, log asumsi, matriks keterlacakan, keterbatasan |
| [docs/ERD.md](docs/ERD.md) | ERD Mermaid, kamus tabel, daftar relasi (dihasilkan dari migrasi) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Keputusan arsitektur, model keamanan, alur data |
| [docs/TESTING.md](docs/TESTING.md) | Hasil pengujian, uji integrasi, yang belum diuji, metode ukur kinerja, uji manual |
| [scripts/preview/README.md](scripts/preview/README.md) | Menjalankan pratinjau lokal dengan data contoh berskala besar |
| [docs/UX.md](docs/UX.md) | Aturan antarmuka yang diterapkan |

## Prasyarat

Node.js 20 atau lebih baru (diuji pada 22), npm, dan satu proyek Supabase (supabase.com atau lokal lewat Supabase CLI dan Docker).

## Instalasi

```bash
npm install
cp .env.example .env.local
```

Isi `.env.local`:

| Variabel | Sumber | Catatan |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase, Project Settings, API | Publik |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase, Project Settings, API (anon atau publishable key) | Publik, aman karena RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase, Project Settings, API | **Rahasia.** Hanya server. Jangan diberi awalan `NEXT_PUBLIC` |
| `NEXT_PUBLIC_APP_URL` | Alamat aplikasi | Contoh `http://localhost:3000` |
| `NEXT_PUBLIC_HOSPITAL_NAME`, `NEXT_PUBLIC_HOSPITAL_ADDRESS` | Identitas pada kwitansi dan layar antrean | Dibaca saat build |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Akun administrator pertama | Hanya dipakai skrip `create:admin`. Kata sandi minimal 10 karakter |
| `DEMO_PASSWORD` | Opsional, untuk `seed:demo` | Kosong berarti dibuat acak dan dicetak sekali |

## Menyiapkan basis data

Pilih satu cara.

**A. Supabase Cloud dengan CLI (disarankan)**

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
```

**B. Supabase Cloud tanpa CLI**: buka SQL Editor, jalankan tujuh berkas pada `supabase/migrations/` secara berurutan (0001 sampai 0007). Jalankan sekali saja.

**C. Lokal**

```bash
npx supabase start
npx supabase db reset     # menerapkan seluruh migrasi
```

Lalu **wajib** di dashboard Supabase (Cloud): Authentication, Providers, Email, matikan "Allow new users to sign up", dan set panjang kata sandi minimum 10. Pada lokal sudah diatur oleh `supabase/config.toml`. Akun hanya dibuat oleh administrator.

## Akun pertama dan data contoh

```bash
npm run create:admin      # membuat administrator dari ADMIN_EMAIL dan ADMIN_PASSWORD
npm run seed:demo         # opsional, hanya untuk pengembangan
```

`seed:demo` membuat satu akun per peran (`registrasi@simrs.test`, `dr.umum@simrs.test`, dan seterusnya, daftar dicetak), jadwal dokter setiap hari 08.00 sampai 14.00 dengan kuota 30, stok awal obat, dan empat pasien contoh. **Jangan jalankan pada proyek produksi.**

## Pengembangan

```bash
npm run dev               # http://localhost:3000
npm run verify            # typecheck, lint, seluruh test, build
npm run test:db           # alur bisnis di PostgreSQL tanpa Supabase
npm run test:unit
npm run docs:erd          # hasilkan ulang docs/ERD.md setelah mengubah migrasi
npm run preview:db        # basis data pratinjau berdata besar, lihat scripts/preview/README.md
```

Test DB tidak memerlukan Supabase atau jaringan. Menambah migrasi: buat berkas baru berawalan cap waktu lebih besar, jangan mengubah migrasi yang sudah diterapkan di lingkungan bersama.

## Peran dan menu

| Peran | Akses utama |
|---|---|
| admin | Seluruh menu, pengguna, data master, jadwal, audit |
| registrasi | Pasien, registrasi kunjungan, antrean, dokumen pasien, tagihan (baca) |
| perawat | Antrean, tanda vital, rekam medis (baca) |
| dokter | Pemeriksaan, SOAP, diagnosis, tindakan, resep, order lab, rekam medis |
| apoteker | Resep, penyerahan obat, stok |
| analis_lab | Hasil dan lampiran laboratorium |
| kasir | Tagihan, diskon, pembayaran, laporan |

Layar antrean publik: `/antrean/display` (tanpa login, tanpa nama pasien), cocok untuk TV ruang tunggu. Tekan tombol aktivasi suara sekali karena peramban memerlukan interaksi pengguna.

## Deploy

Aplikasi dibangun dengan `output: "standalone"`.

**Vercel**: impor repositori, isi variabel pada tabel di atas (Production dan Preview), deploy. `SUPABASE_SERVICE_ROLE_KEY` tandai sebagai Sensitive.

**Docker**

```bash
docker build -t simrs-rawat-jalan \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=... \
  --build-arg NEXT_PUBLIC_APP_URL=https://simrs.contoh.id \
  --build-arg NEXT_PUBLIC_HOSPITAL_NAME="Rumah Sakit Contoh" .
docker run -p 3000:3000 -e SUPABASE_SERVICE_ROLE_KEY=... \
  -e NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co \
  -e NEXT_PUBLIC_SUPABASE_ANON_KEY=... simrs-rawat-jalan
```

**Node mandiri**

```bash
npm run build && npm start     # menjalankan .next/standalone/server.js
```

Pada Supabase, set Authentication, URL Configuration, Site URL ke alamat aplikasi.

### Daftar periksa produksi

1. Pendaftaran mandiri dimatikan, kata sandi minimum 10.
2. Ganti seluruh data referensi contoh (tarif, penjamin, obat, tes lab) dengan data rumah sakit. Impor ICD-10 lengkap.
3. `SUPABASE_SERVICE_ROLE_KEY` hanya ada di variabel server.
4. Aktifkan backup harian dan Point in Time Recovery di Supabase. Tetapkan masa simpan rekam medis menurut regulasi yurisdiksi Anda.
5. Pasang HTTPS, tambahkan Content-Security-Policy sesuai domain Anda.
6. Jalankan daftar uji manual di `docs/TESTING.md` bagian 7 pada lingkungan staging.
7. Jangan jalankan `seed:demo`.

## Pemecahan masalah

| Gejala | Penyebab umum | Tindakan |
|---|---|---|
| Login: "Layanan belum dapat dihubungi" | URL atau kunci Supabase salah, atau proyek dijeda | Periksa `.env.local`, status proyek |
| Login berhasil lalu kembali ke `/login?error=profil` | Akun Auth ada tetapi tanpa baris `profiles`, atau nonaktif | Jalankan `create:admin` atau buat lewat menu Pengguna |
| `permission denied` atau data kosong | Migrasi 0003 belum diterapkan | Terapkan seluruh migrasi berurutan |
| Pendaftaran: "Dokter tidak memiliki jadwal praktik hari ini" | Belum ada jadwal pada hari itu | Menu Jadwal dokter |
| Unggah berkas gagal | Bucket belum ada (migrasi 0003) atau berkas lebih dari 5 MB | Periksa migrasi dan ukuran |
| Build gagal karena env | Variabel `NEXT_PUBLIC_*` belum ada | Isi sebelum build (Docker: `--build-arg`) |

## Keterbatasan

Lihat [docs/SRS.md](docs/SRS.md) bagian 8: tanpa integrasi BPJS, Satu Sehat, atau LIS, tanpa batch dan kedaluwarsa obat, tanpa retur pembayaran, tanpa CSP bawaan, tanpa MFA, ICD-10 hanya 60 kode contoh.
