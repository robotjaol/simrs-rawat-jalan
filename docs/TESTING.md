# Pengujian SIMRS Rawat Jalan

Dokumen ini hanya mencatat hasil yang benar-benar dijalankan. Tanggal eksekusi: 17 November 2026. Lingkungan: Node.js 22, Linux, PGlite 0.3 (PostgreSQL WASM).

## 1. Ringkasan hasil

| Pemeriksaan | Perintah | Hasil |
|---|---|---|
| Tipe statis | `npm run typecheck` | 0 galat |
| Lint | `npm run lint` | 0 galat, 0 peringatan |
| Test alur DB | `npm run test:db` | 34 lulus (33 alur, 1 migrasi) |
| Test unit | `npm run test:unit` | 35 lulus (34 fungsi murni, 1 kecocokan embed) |
| Build produksi | `npm run build` | Berhasil, 36 rute, tanpa galat |
| Server standalone | `node .next/standalone/server.js` | Halaman dan aset statis menjawab 200 |
| Smoke peramban | Playwright (Chromium) | Lihat bagian 3 |
| Integrasi PostgreSQL 16 + PostgREST 12, 1.429 kunjungan | Playwright, 6 peran | Lihat bagian 4. Empat cacat aplikasi ditemukan dan diperbaiki |
| Seluruhnya | `npm run verify` | Lulus, sekitar 51 detik |

## 2. Cakupan test DB (`tests/db/flow.test.ts`)

Test berjalan pada basis data yang menerapkan ketujuh migrasi, dengan peran `anon`, `authenticated`, dan `auth.uid()` yang meniru Supabase. Setiap test menjalankan SQL sebagai pengguna tertentu, sehingga RLS dan `require_role` ikut teruji.

| Kelompok | Skenario yang dibuktikan |
|---|---|
| Kontrol akses (6) | Registrasi dapat membuat pasien. Perawat tidak. NIK tidak valid ditolak. Anon ditolak membaca pasien tetapi dapat membaca papan antrean (5 poli). Audit hanya admin. Kasir tidak dapat membaca encounter |
| Registrasi dan antrean (7) | Antrean A-001 lalu A-002. Tagihan konsultasi terbentuk. Kunjungan aktif ganda ditolak. BPJS wajib nomor kartu. Kuota ditegakkan. Peran non registrasi ditolak. Pembatalan membatalkan tagihan |
| Pemeriksaan (7) | Tidak dapat periksa sebelum dipanggil dan tanda vital. Perawat mengisi vital, tidak SOAP. Vital di luar rentang ditolak. Dokter lain ditolak. Finalisasi tanpa diagnosis ditolak. Diagnosis, tindakan, resep, order lab berhasil. Resep tersembunyi dari antrean farmasi sampai rekam medis dikunci dan apoteker tidak dapat membaca encounter. Finalisasi mengunci dan melepas resep |
| Farmasi (3) | Stok kurang gagal. Stok masuk lalu penyerahan menulis buku stok dan tagihan. Penyerahan ganda dan stok negatif ditolak |
| Laboratorium (2) | Flag otomatis rendah, normal, tinggi. Dokter tidak dapat mengisi hasil |
| Billing (5) | Diskon wajib alasan dan batas. Non tunai wajib referensi dan kelebihan bayar ditolak. Bayar sebagian lalu lunas. BPJS 100 persen. Pembayaran diblokir saat resep tertunda |
| Laporan dan audit (2) | Dashboard dan laporan menghitung benar. Audit pembayaran tercatat |

## 3. Pengujian peramban

Dijalankan pada build produksi dengan backend Supabase sengaja tidak terjangkau, untuk menguji penanganan galat.

| Pemeriksaan | Hasil |
|---|---|
| Halaman terlindungi tanpa sesi (`/`, `/dashboard`, `/pasien`, `/admin/audit`, `/laporan/export`, rute tak dikenal) | Semua 307 ke `/login?next=...` |
| `/login` dan `/antrean/display` tanpa sesi | 200 |
| Validasi saat isian ditinggalkan (email salah) | Pesan galat tampil |
| Kirim login saat backend mati | Tampil pesan alert terkendali, tidak ada halaman galat |
| Layar antrean saat backend mati | Pesan koneksi terputus dan percobaan ulang otomatis |
| Gulir horizontal pada 1280 px dan 375 px | Tidak ada |
| Header keamanan | X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy hadir |

Satu temuan dari pengujian ini sudah diperbaiki: pesan login sebelumnya menuduh kredensial salah ketika server tidak terjangkau. Sekarang gangguan jaringan memakai pesan berbeda.

## 4. Integrasi pada PostgreSQL 16 dan PostgREST 12 sungguhan

Tanggal 17 November 2026. Seluruh migrasi diterapkan pada PostgreSQL 16, PostgREST 12.2.12 melayani API, dan aplikasi (build produksi, mode standalone) dijalankan terhadapnya. Auth ditiru oleh gateway kecil yang menerbitkan JWT, Storage tidak dijalankan. Data: 480 pasien, 1.429 kunjungan selama 30 hari, 62 kunjungan hari ini dalam berbagai status, dibangkitkan lewat fungsi bisnis asli sebagai pengguna yang sesuai. Cara mengulang: [scripts/preview/README.md](../scripts/preview/README.md).

Pengujian ini penting karena test DB pada PGlite tidak melewati PostgREST, sehingga kueri relasi (`embed`) dan RLS pada jalur API baru teruji di sini.

### 4.1 Yang dijalankan

| Pemeriksaan | Hasil |
|---|---|
| Penerapan 7 migrasi pada PostgreSQL 16 | Bersih |
| Login lewat formulir UI untuk 6 peran | Berhasil, masing-masing mendarat di halaman yang benar |
| 30 halaman utama per peran, desktop 1440 px | Semua terender dengan data, tanpa galat konsol atau HTTP 4xx dan 5xx |
| 7 halaman pada 390 px | Terender, tanpa gulir horizontal pada halaman |
| Dokter mengisi SOAP, diagnosis utama, tindakan, resep, order lab lewat UI | Berhasil. Tagihan dan nomor dokumen terbentuk |
| Dokter menyelesaikan pemeriksaan | Berhasil, rekam medis terkunci, resep dilepas ke farmasi |
| Apoteker memproses lalu menyerahkan obat | Berhasil, stok berkurang, tagihan obat masuk |
| Analis lab mengisi hasil lalu memverifikasi | Berhasil, penanda Normal dan Tinggi benar (Hb 14,2 normal, leukosit 11250 tinggi) |
| Kasir membayar tagihan | Berhasil, status menjadi Lunas, pembayaran dan audit tercatat |
| Pembayaran diblokir bila resep belum diserahkan atau pemeriksaan belum selesai | Berfungsi, pesan penyebab tampil |
| Layar antrean tanpa login memanggil `queue_display` | Berhasil setelah gateway diperbaiki |

### 4.2 Cacat yang ditemukan dan sudah diperbaiki

Tidak satu pun tertangkap oleh test otomatis sebelumnya.

| No | Gejala | Akar masalah | Perbaikan | Bukti |
|---|---|---|---|---|
| 1 | Daftar Resep farmasi kosong padahal 2 resep siap. Banner "belum diselesaikan dokter" tampil pada resep yang sudah final | Halaman membaca `encounters` lewat embed. RLS hanya mengizinkan dokter, perawat, dan admin membaca `encounters`, jadi embed kosong untuk apoteker. Pembatasan itu disengaja karena `encounters` memuat SOAP | Kolom `prescriptions.released_at` diisi trigger saat rekam medis final (migrasi 0006). Farmasi membaca kolom itu, bukan `encounters` | Test DB baru: apoteker tidak dapat membaca encounter, `released_at` terisi saat finalisasi. Daftar farmasi menampilkan 2 resep |
| 2 | Tombol Proses dan Serahkan tampil pada resep yang belum dilepas | Kondisi tampil memakai status embed yang sama (cacat 1) | Tombol hanya tampil bila `released_at` terisi. Server tetap menolak (fungsi DB memeriksa status final) | Tangkapan layar sebelum dan sesudah |
| 3 | Kartu dashboard "Resep menunggu" menghitung 5, daftar farmasi menunjukkan 2. Daftar dashboard apoteker memuat resep yang belum dilepas | `dashboard_stats` dan kueri dashboard tidak memakai status lepas | `dashboard_stats` dihitung dari `released_at` (migrasi 0006), kueri dashboard disesuaikan | Kartu dan daftar kini sama dengan daftar farmasi |
| 4 | Halaman Jejak audit memerlukan 3,2 detik (TTFB median) pada 39.108 baris. Kueri `limit 2000` memerlukan 1,7 detik | Kebijakan RLS memanggil `private.has_role()` yang `SECURITY DEFINER` dan tidak dapat di-inline, sehingga dievaluasi per baris (sekitar 0,85 ms per baris) | Semua 29 kebijakan yang memakainya dibungkus `(select ...)` sehingga dievaluasi sekali per kueri, ditambah indeks `audit_logs(created_at desc)` (migrasi 0007). Semantik akses tidak berubah, 34 test DB tetap lulus | Kueri 1.7 s menjadi 11 ms. Halaman audit 3.227 ms menjadi 110 ms. Rekam medis 669 ms menjadi 100 ms |

Satu cacat pada alat pratinjau (bukan aplikasi): gateway menggandakan header `Access-Control-Allow-Origin` dari PostgREST sehingga layar antrean menampilkan "koneksi terputus". Diperbaiki pada `scripts/preview/gateway.mjs`. Pada Supabase nyata gerbang ini ditangani Supabase.

### 4.3 Waktu respons setelah perbaikan

TTFB median dari 8 muatan, satu mesin untuk aplikasi dan basis data, satu pengguna, tanpa latensi jaringan. Ini bukan jaminan kinerja produksi.

| Halaman | Isi data | Sebelum | Sesudah |
|---|---|---|---|
| Dashboard | 1.429 kunjungan | 104 ms | 108 ms |
| Laporan 1 sampai 17 November | 780 kunjungan | 123 ms | 108 ms |
| Jejak audit | 39.108 baris | 3.227 ms | 110 ms |
| Daftar pasien | 480 pasien | 178 ms | 80 ms |
| Antrean hari ini | 62 kunjungan | 130 ms | 93 ms |
| Daftar tagihan | 1.429 tagihan | 265 ms | 103 ms |
| Rekam medis | 1.337 encounter | 669 ms | 100 ms |

### 4.4 Temuan yang belum dapat diulang

Satu galat hidrasi React (#418) muncul sekali pada halaman Antrean ukuran ponsel dalam satu putaran 43 halaman. Enam pemuatan ulang berikutnya bersih, dan tidak ditemukan sumber yang jelas (format waktu sudah memakai zona `Asia/Jakarta` eksplisit). Dicatat sebagai terbuka, pantau pada pemakaian nyata.

### 4.5 Batas pengujian ini

Auth ditiru, jadi masa berlaku token, penyegaran sesi, dan kebijakan kata sandi Supabase tidak teruji. Storage tidak dijalankan, jadi unggah dan unduh berkas tidak teruji. Beban satu pengguna pada data sintetis tidak menggantikan uji beban.

## 5. Yang belum diuji (terbuka)

Hal berikut belum terbukti dan harus diuji sebelum dipakai untuk pelayanan nyata.

| Area | Alasan belum | Cara menutup |
|---|---|---|
| Supabase nyata (GoTrue Auth dan Storage) | PostgREST dan RLS sudah teruji (bagian 4), tetapi Auth ditiru dan Storage tidak dijalankan | Terapkan migrasi, jalankan `create:admin` dan `seed:demo`, ikuti daftar uji manual bagian 6 |
| Unggah dan unduh berkas lewat Storage | Bergantung Supabase nyata | Uji manual langkah 9 dan 11 pada bagian 6 |
| Alur UI end to end dengan Auth nyata | Alur UI sudah dijalankan dengan Auth tiruan (bagian 4) | Ulangi pada Supabase lokal (`supabase start`) atau proyek uji |
| Kinerja dengan data besar | Belum ada pengukuran | Bagian 5 |
| Aksesibilitas dengan pembaca layar | Belum dilakukan | Audit NVDA atau VoiceOver, ditambah axe-core |
| FR-AUTH-04 dan FR-AUTH-05 | Tidak ada test otomatis | Uji manual langkah 2 |
| Skrip `create-admin.mjs`, `seed-demo.mjs` | Hanya dicek sintaksnya. Perlu Auth Admin API nyata | Jalankan pada proyek uji, periksa keluaran dan baris pada `profiles` |
| Beban bersamaan (dua petugas mendaftar serentak) | Penguncian baris dirancang, tetapi uji konkurensi belum ada | Skrip dua koneksi paralel ke `register_visit` |

## 6. Metode ukur kinerja (NFR-PER-01)

1. Isi 10.000 kunjungan dan 2.000 pasien dengan skrip SQL pada proyek uji.
2. Jalankan `EXPLAIN (ANALYZE, BUFFERS)` untuk kueri halaman daftar: kunjungan per tanggal dan status (indeks `visits_date_status_idx`), cari pasien (`patients_name_idx`), tagihan per status (`invoices_status_idx`).
3. Kriteria lulus: persentil ke-95 waktu eksekusi kurang dari 500 ms, tidak ada `Seq Scan` pada tabel lebih dari 10.000 baris untuk kueri tersebut.
4. Pencarian `ilike '%kata%'` memakai pola depan wildcard dan tidak dapat memakai indeks btree. Bila lambat, tambahkan ekstensi `pg_trgm` dengan indeks GIN pada `full_name` dan `medical_record_no`.

## 7. Daftar uji manual setelah deploy

1. Masuk sebagai admin (hasil `create:admin`). Buka Pengguna, buat satu akun per peran.
2. Nonaktifkan satu akun, pastikan tidak dapat masuk. Coba nonaktifkan akun sendiri, harus ditolak.
3. Admin: tambah jadwal dokter untuk hari ini, kuota 2.
4. Registrasi: buat pasien dengan alergi penisilin. Daftarkan kunjungan, ulangi untuk pasien sama (harus ditolak). Daftarkan dua pasien lain, pendaftaran ketiga ditolak karena kuota.
5. Buka `/antrean/display` di jendela terpisah tanpa login. Pastikan hanya kode antrean tampil.
6. Perawat: panggil pasien, catat tanda vital. Layar antrean menampilkan nomor.
7. Dokter: mulai periksa, isi SOAP, tambah diagnosis utama, tindakan, resep amoxicillin (harus muncul peringatan alergi), order lab. Finalisasi, lalu coba ubah SOAP (harus ditolak).
8. Apoteker: tambah stok, proses dan serahkan resep. Periksa stok berkurang dan riwayat stok.
9. Analis lab: isi hasil dengan nilai di bawah, di dalam, dan di atas rentang. Unggah lampiran PDF, coba berkas 6 MB dan .exe (harus ditolak).
10. Kasir: pastikan pembayaran diblokir bila ada penghalang, beri diskon dengan alasan, bayar sebagian lalu lunas, cetak kwitansi.
11. Registrasi: unggah dokumen pasien, buka lewat tautan, pastikan peran kasir tidak dapat membukanya.
12. Admin: lihat Jejak audit, ekspor CSV kunjungan dan pembayaran, buka di spreadsheet, pastikan tidak ada sel yang menjalankan formula.
13. Pastikan peran kasir membuka `/rekam-medis` dialihkan dengan pesan akses ditolak.

## 8. Cara menjalankan

```bash
npm install
npm run verify        # typecheck, lint, seluruh test, build
npm run test:db       # hanya alur bisnis di PostgreSQL
npm run test:unit     # hanya fungsi murni dan kecocokan embed
npm run docs:erd      # hasilkan ulang docs/ERD.md
npm run preview:db    # basis data pratinjau berdata besar (lihat scripts/preview/README.md)
```
