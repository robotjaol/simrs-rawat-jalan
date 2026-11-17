# Software Requirements Specification: SIMRS Rawat Jalan

Struktur dokumen mengacu pada ISO/IEC/IEEE 29148:2018 (requirements engineering). Mutu produk dipetakan ke model ISO/IEC 25010. Versi 1.0, 14 November 2026.

Setiap requirement punya ID unik, kriteria penerimaan yang dapat diuji, dan tautan ke kode dan test pada bagian 7. Label sumber: **[Gambar]** berasal dari README pada gambar yang diberikan, **[Turunan]** disimpulkan dari praktik pelayanan rawat jalan, **[Asumsi]** keputusan yang diambil karena sumber tidak menjelaskan (lihat bagian 6).

## 1. Pendahuluan

### 1.1 Tujuan
Menetapkan kebutuhan fungsional dan nonfungsional sistem informasi manajemen rumah sakit untuk layanan rawat jalan: registrasi pasien, manajemen antrean, rekam medis elektronik (EMR), farmasi, laboratorium, serta billing dan pembayaran.

### 1.2 Lingkup
Dalam lingkup: seluruh alur kunjungan rawat jalan dari pendaftaran sampai pembayaran, administrasi pengguna, data master, laporan, dan jejak audit.

Di luar lingkup versi 1.0: rawat inap dan IGD, integrasi satu sehat atau bridging BPJS (VClaim, antrean online), pengiriman klaim elektronik, integrasi alat laboratorium (LIS/HL7), tanda tangan elektronik tersertifikasi, pembayaran online, inventori gudang farmasi multi lokasi dengan batch dan kedaluwarsa. Alasan dan dampaknya ada di bagian 8.

### 1.3 Definisi

| Istilah | Arti |
|---|---|
| SIMRS | Sistem informasi manajemen rumah sakit |
| EMR / RME | Electronic medical record / rekam medis elektronik |
| Kunjungan (visit) | Satu pendaftaran pasien ke satu poli pada satu tanggal |
| Encounter | Catatan klinis dari satu kunjungan: tanda vital, SOAP, diagnosis, tindakan, resep, order lab |
| SOAP | Subjective, Objective, Assessment, Plan |
| ICD-10 | Klasifikasi penyakit WHO revisi 10 |
| RLS | Row Level Security pada PostgreSQL |
| RPC | Fungsi database yang dipanggil dari aplikasi, dipakai untuk aturan bisnis transaksional |
| WIB | Asia/Jakarta (UTC+7), zona waktu hari kerja sistem |

### 1.4 Referensi
ISO/IEC/IEEE 29148:2018; ISO/IEC 25010:2023; ICD-10 (WHO); WCAG 2.2 level AA (target desain); OWASP ASVS 4.0 (acuan kontrol keamanan); dokumentasi Supabase (Auth, RLS, Storage) dan Next.js App Router.

## 2. Deskripsi umum

### 2.1 Perspektif produk
Aplikasi web satu repositori. Frontend dan lapisan server berjalan di Next.js (App Router, Server Components, Server Actions). Data, autentikasi, dan penyimpanan berkas ada di Supabase. Aturan bisnis yang harus atomik (kuota, nomor antrean, stok, tagihan, pembayaran) berada di fungsi PostgreSQL agar tidak dapat dilewati klien. Rincian di `docs/ARCHITECTURE.md`.

Catatan atas sumber: README pada gambar menyebut React.js, Yii2, Node.js, dan PostgreSQL. Permintaan pengguna menetapkan ulang tumpukan teknologi menjadi Next.js, TypeScript, dan Supabase (PostgreSQL). Seluruh enam modul pada gambar dipertahankan.

### 2.2 Kelas pengguna

| Peran | Tanggung jawab utama | Menu yang terbuka |
|---|---|---|
| admin | Pengguna, data master, jadwal, audit, pengawasan | Semua, termasuk Administrasi |
| registrasi | Pasien baru, registrasi kunjungan, dokumen pasien | Registrasi, Pasien, Antrean, Billing (baca) |
| perawat | Memanggil pasien, tanda vital | Antrean, Pemeriksaan, Rekam medis, Pasien |
| dokter | Pemeriksaan, diagnosis, tindakan, resep, order lab | Antrean, Pemeriksaan, Rekam medis, Pasien, Laboratorium |
| apoteker | Resep, penyerahan obat, stok | Resep farmasi, Stok obat |
| analis_lab | Hasil dan lampiran laboratorium | Laboratorium |
| kasir | Tagihan, diskon, pembayaran, laporan | Billing, Laporan |

Layar antrean publik (`/antrean/display`) tidak memerlukan login dan tidak menampilkan data identitas pasien.

### 2.3 Lingkungan operasi
Peramban modern (Chromium, Firefox, Safari dua versi terakhir) pada layar 375 px sampai 1920 px. Server Node.js 20 atau lebih baru. Basis data PostgreSQL 15 atau lebih baru yang dikelola Supabase.

### 2.4 Batasan
Zona waktu hari kerja WIB. Bahasa antarmuka Indonesia. Ukuran berkas maksimum 5 MB, tipe PDF, PNG, JPEG. Data pasien tergolong data kesehatan yang sensitif, sehingga akses dibatasi per peran di tingkat basis data.

### 2.5 Asumsi dan ketergantungan
Lihat bagian 6. Ketergantungan eksternal: proyek Supabase aktif, penyedia hosting Node.js atau Vercel.

## 3. Kebutuhan fungsional

Format: ID, kebutuhan, kriteria penerimaan (KP).

### 3.1 Autentikasi dan otorisasi (FR-AUTH)

| ID | Kebutuhan | Kriteria penerimaan | Sumber |
|---|---|---|---|
| FR-AUTH-01 | Staf masuk dengan email dan kata sandi | Kredensial salah menampilkan pesan tanpa membocorkan mana yang salah. Gangguan jaringan menampilkan pesan berbeda dari kredensial salah | Turunan |
| FR-AUTH-02 | Semua halaman selain `/login` dan `/antrean/display` memerlukan sesi | Permintaan tanpa sesi dialihkan ke `/login?next=...` (diverifikasi pada 6 rute dengan curl) | Turunan |
| FR-AUTH-03 | Akses dibatasi per peran pada tiga lapis: menu, server action, dan RLS | Peran tanpa hak mendapat pengalihan dengan pesan, dan basis data menolak walau klien dilewati | Turunan |
| FR-AUTH-04 | Akun nonaktif tidak dapat masuk dan sesinya dicabut | Admin menonaktifkan akun, sesi global dicabut, profil nonaktif ditolak oleh `getSession` | Turunan |
| FR-AUTH-05 | Admin tidak dapat menonaktifkan atau menurunkan peran akunnya sendiri | Aksi ditolak dengan pesan | Turunan |

### 3.2 Registrasi pasien (FR-REG) [Gambar: poin 1]

| ID | Kebutuhan | Kriteria penerimaan |
|---|---|---|
| FR-REG-01 | Tambah dan ubah data pasien: nama, NIK, tempat dan tanggal lahir, jenis kelamin, golongan darah, status menikah, pekerjaan, alamat, telepon, email, kontak darurat, alergi, penjamin | Nama minimal 2 karakter, tanggal lahir tidak di masa depan, jenis kelamin wajib |
| FR-REG-02 | Nomor rekam medis dibuat otomatis, unik, berurutan, format `RM-000001` | Dua pasien tidak pernah menerima nomor sama |
| FR-REG-03 | NIK opsional, bila diisi harus 16 digit angka dan unik | NIK 15 digit atau ganda ditolak oleh aplikasi dan basis data |
| FR-REG-04 | Pencarian pasien dengan nama, nomor RM, NIK, atau telepon | Hasil berhalaman, karakter filter PostgREST dibersihkan (diuji unit) |
| FR-REG-05 | Unggah dan hapus dokumen pasien (KTP, kartu penjamin, rujukan, lainnya) | Hanya PDF, PNG, JPEG sampai 5 MB. Bucket privat, akses via URL bertanda tangan |
| FR-REG-06 | Daftarkan kunjungan: pilih poli, dokter, penjamin, jenis kunjungan (baru atau lama), keluhan | Dokter harus berjadwal pada hari itu di poli tersebut |
| FR-REG-07 | Kuota dokter per hari ditegakkan | Pendaftaran ke-(kuota+1) ditolak dengan pesan kuota penuh |
| FR-REG-08 | Satu pasien tidak boleh punya dua kunjungan aktif pada poli dan tanggal yang sama | Pendaftaran ganda ditolak, kunjungan yang dibatalkan tidak menghalangi |
| FR-REG-09 | Penjamin yang mewajibkan nomor kartu (BPJS, asuransi) menolak pendaftaran tanpa nomor | Pesan menyebut nomor kartu wajib |
| FR-REG-10 | Peringatan alergi pasien terlihat pada ringkasan pasien dan saat meresepkan | Lihat FR-EMR-08 |

### 3.3 Manajemen antrean (FR-QUE) [Gambar: poin 2]

| ID | Kebutuhan | Kriteria penerimaan |
|---|---|---|
| FR-QUE-01 | Nomor antrean per poli per hari, berawalan huruf poli (contoh A-001, A-002), dimulai ulang tiap hari WIB | Nomor berurutan tanpa celah dan tanpa duplikat walau dua petugas mendaftar bersamaan (penguncian baris) |
| FR-QUE-02 | Papan antrean petugas: filter tanggal, poli, status; aksi panggil, mulai periksa, tandai tidak hadir, batalkan | Transisi status hanya sesuai urutan: menunggu, dipanggil, diperiksa, selesai. Salah urutan ditolak |
| FR-QUE-03 | Pembatalan kunjungan memerlukan alasan dan konfirmasi bernama | Tagihan terkait menjadi batal |
| FR-QUE-04 | Layar antrean publik untuk ruang tunggu: nomor yang dipanggil, per poli, tanpa nama pasien | Memuat ulang otomatis tiap 5 detik. Pengumuman suara (Web Speech API) aktif setelah pengguna menekan tombol aktivasi |
| FR-QUE-05 | Jika koneksi terputus, layar publik menampilkan pesan dan mencoba lagi sendiri | Terverifikasi di peramban dengan backend tidak terjangkau |

### 3.4 Rekam medis elektronik (FR-EMR) [Gambar: poin 3]

| ID | Kebutuhan | Kriteria penerimaan |
|---|---|---|
| FR-EMR-01 | Perawat mencatat tanda vital: tekanan darah, nadi, napas, suhu, SpO2, berat, tinggi, skala nyeri | Nilai di luar rentang fisiologis ditolak (contoh sistolik 40 sampai 300). BMI dihitung otomatis satu desimal |
| FR-EMR-02 | Tanda vital abnormal diberi penanda warna dan teks | Ambang pada `lib/clinical.ts`, diuji unit |
| FR-EMR-03 | Pemeriksaan hanya dapat dimulai setelah pasien dipanggil dan tanda vital tercatat | Percobaan lebih awal ditolak |
| FR-EMR-04 | Hanya dokter yang ditetapkan pada kunjungan yang mengisi SOAP | Dokter lain ditolak. Perawat tidak dapat mengisi SOAP |
| FR-EMR-05 | Diagnosis ICD-10 dari master, tepat satu diagnosis utama, boleh ada diagnosis sekunder | Diagnosis ganda pada satu encounter ditolak oleh indeks unik |
| FR-EMR-06 | Tindakan medis dari master layanan, harga dikunci saat dipilih | Perubahan tarif master tidak mengubah tagihan lama |
| FR-EMR-07 | Resep: obat, jumlah, aturan pakai | Satu obat sekali per resep, jumlah lebih dari nol, aturan pakai wajib |
| FR-EMR-08 | Peringatan konflik alergi (nama obat, nama generik, golongan seperti penisilin dan NSAID) dengan konfirmasi eksplisit | Pencocokan diuji unit. Tanpa konfirmasi, obat tidak ditambahkan |
| FR-EMR-09 | Order laboratorium dari master tes | Order dapat dibatalkan hanya sebelum hasil diisi |
| FR-EMR-10 | Finalisasi encounter mengunci catatan | Wajib ada tanda vital, assessment, dan diagnosis utama. Setelah final, semua perubahan ditolak oleh trigger basis data |
| FR-EMR-11 | Riwayat rekam medis per pasien lintas kunjungan | Menampilkan encounter final, diagnosis, resep, hasil lab. Akses perawat, dokter, admin |

### 3.5 Layanan farmasi (FR-PHA) [Gambar: poin 4]

| ID | Kebutuhan | Kriteria penerimaan |
|---|---|---|
| FR-PHA-01 | Antrean resep dengan status menunggu, diproses, diserahkan, batal | Filter status dan pencarian. Resep baru dapat diproses setelah pemeriksaan difinalisasi dokter |
| FR-PHA-02 | Penyerahan obat mengurangi stok secara atomik dan menulis buku stok | Stok kurang membatalkan seluruh penyerahan dengan pesan jumlah tersedia. Penyerahan ganda ditolak |
| FR-PHA-03 | Penyerahan menambahkan baris obat ke tagihan dengan harga saat itu | Subtotal tagihan bertambah sebesar jumlah kali harga |
| FR-PHA-04 | Master obat dan stok: tambah obat, ubah, stok masuk, koreksi dengan catatan | Stok tidak boleh negatif. Pengeluaran stok hanya melalui penyerahan resep |
| FR-PHA-05 | Peringatan stok menipis dan habis | Kondisi Aman, Menipis (stok kurang dari atau sama dengan minimum), Habis |
| FR-PHA-06 | Pembatalan resep oleh dokter pemilik, apoteker, atau admin | Hanya resep berstatus menunggu atau diproses. Resep yang sudah diserahkan tidak dapat dibatalkan, tagihan dihitung ulang |

### 3.6 Layanan laboratorium (FR-LAB) [Gambar: poin 5]

| ID | Kebutuhan | Kriteria penerimaan |
|---|---|---|
| FR-LAB-01 | Daftar order dengan status dipesan, diproses, selesai, batal | Filter dan pencarian |
| FR-LAB-02 | Analis mengisi hasil per tes, nilai numerik dibandingkan rentang rujukan | Flag otomatis rendah, normal, tinggi. Format desimal Indonesia dan internasional diterima (5,6 dan 5.6 sama) |
| FR-LAB-03 | Rentang rujukan dan satuan disalin ke order saat dipesan | Perubahan master tidak mengubah hasil lama |
| FR-LAB-04 | Unggah lampiran hasil (PDF, PNG, JPEG, maksimum 5 MB) | Bucket privat, hanya dokter, analis, admin yang dapat melihat |
| FR-LAB-05 | Penyelesaian order mengunci hasil dan menambahkan tes ke tagihan | Penyelesaian ditolak bila ada tes tanpa hasil. Dokter tidak dapat mengisi hasil. Order selesai tidak dapat diubah |
| FR-LAB-06 | Dokter melihat hasil dan flag pada halaman pemeriksaan | Tampil dengan tanda warna dan teks |

### 3.7 Billing dan pembayaran (FR-BIL) [Gambar: poin 6]

| ID | Kebutuhan | Kriteria penerimaan |
|---|---|---|
| FR-BIL-01 | Tagihan dibuat otomatis saat registrasi dengan biaya konsultasi poli | Subtotal awal sama dengan tarif poli |
| FR-BIL-02 | Baris tagihan otomatis dari tindakan, obat yang diserahkan, dan tes lab selesai | Tidak ada baris ganda untuk sumber yang sama (kunci unik sumber) |
| FR-BIL-03 | Penjamin menentukan porsi tanggungan (persen) | BPJS 100 persen membuat sisa tagihan nol. Asuransi 80 persen menyisakan 20 persen |
| FR-BIL-04 | Diskon dengan alasan wajib, tidak melebihi subtotal | Diskon tanpa alasan atau berlebih ditolak |
| FR-BIL-05 | Pembayaran sebagian dan lunas, metode tunai, transfer, kartu debit, kartu kredit, QRIS | Non tunai wajib nomor referensi. Kelebihan bayar ditolak. Status belum bayar, sebagian, lunas mengikuti total terbayar |
| FR-BIL-06 | Pembayaran diblokir bila resep atau order lab masih berjalan, atau kunjungan belum selesai | Pesan menyebut penyebab, kasir melihat daftar penghalang tanpa membaca data klinis |
| FR-BIL-07 | Kwitansi dapat dicetak | Stylesheet cetak menyembunyikan navigasi, identitas rumah sakit dari konfigurasi |
| FR-BIL-08 | Pembayaran tidak dapat diubah atau dihapus dari aplikasi | Koreksi dilakukan dengan prosedur di luar aplikasi (lihat 8) |

### 3.8 Laporan (FR-RPT)

| ID | Kebutuhan | Kriteria penerimaan |
|---|---|---|
| FR-RPT-01 | Dashboard per peran: kunjungan hari ini, antrean, resep tertunda, order lab tertunda, pendapatan hari ini | Angka berasal dari `dashboard_stats()` dan dibatasi hari WIB |
| FR-RPT-02 | Laporan periode: kunjungan per status, per poli, per hari, pendapatan total dan per metode, 10 diagnosis teratas, rata-rata waktu tunggu | Rentang tanggal divalidasi (awal tidak setelah akhir, maksimum 366 hari), default awal bulan sampai hari ini |
| FR-RPT-03 | Ekspor CSV kunjungan dan pembayaran | Sel berawalan `=`, `+`, `-`, `@`, tab diberi apostrof (cegah formula injection), BOM UTF-8 agar Excel membaca benar. Maksimum 10.000 baris |

### 3.9 Administrasi (FR-ADM)

| ID | Kebutuhan | Kriteria penerimaan |
|---|---|---|
| FR-ADM-01 | Kelola pengguna: buat, ubah peran, penempatan poli, nonaktifkan, atur ulang kata sandi | Kata sandi minimal 10 karakter. Dokter wajib punya poli |
| FR-ADM-02 | Kelola data master: poli, penjamin, layanan, tes lab, ICD-10 | Validasi tipe dan wajib isi sebelum disimpan, kode unik |
| FR-ADM-03 | Kelola jadwal dokter: hari, jam, kuota, banyak sesi | Jam selesai harus setelah jam mulai, hapus dengan konfirmasi bernama |
| FR-ADM-04 | Jejak audit: siapa, kapan, apa yang berubah | Dicatat otomatis oleh trigger untuk 18 tabel, hanya admin yang dapat membaca, tidak ada fungsi ubah atau hapus dari aplikasi |

## 4. Kebutuhan nonfungsional

Nilai pada kolom "Target" adalah kriteria penerimaan. Kolom "Status bukti" menyatakan apa yang sudah benar-benar diukur pada versi ini.

| ID | Atribut (ISO 25010) | Kebutuhan | Target | Status bukti |
|---|---|---|---|---|
| NFR-SEC-01 | Keamanan, kerahasiaan | Semua tabel memakai RLS, anon tidak punya hak tabel | 26 dari 26 tabel RLS aktif, anon hanya `queue_display()` | Diuji: anon ditolak membaca pasien |
| NFR-SEC-02 | Keamanan, akuntabilitas | Perubahan data penting tercatat dengan pelaku | 18 tabel diaudit | Diuji: audit pembayaran tercatat |
| NFR-SEC-03 | Keamanan | Kunci layanan (service role) tidak pernah sampai ke peramban | Hanya di modul `server-only`, tidak berawalan `NEXT_PUBLIC` | Ditinjau pada kode. Build berhasil dengan `server-only` |
| NFR-SEC-04 | Keamanan | Header keamanan HTTP | X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy | Terverifikasi dengan curl. CSP belum dipasang (lihat 8) |
| NFR-SEC-05 | Keamanan | Berkas privat dan terbatas | Bucket tidak publik, 5 MB, tiga tipe MIME | Ada pada migrasi, perlu verifikasi di proyek Supabase nyata |
| NFR-SEC-06 | Keamanan | Kata sandi | Minimal 10 karakter pada pembuatan dan pengaturan ulang | Diuji unit (skema) |
| NFR-REL-01 | Keandalan, integritas | Operasi multi langkah atomik | Nomor antrean, stok, tagihan, pembayaran dalam satu transaksi fungsi | 32 test alur DB lulus |
| NFR-REL-02 | Keandalan | Tidak ada nomor dokumen ganda | KJ, RX, LAB, INV, PAY unik per hari | Uji alur dan batasan unik |
| NFR-REL-03 | Keandalan | Kegagalan backend tidak menjatuhkan aplikasi | Pesan terkendali, bukan halaman galat | Diuji di peramban: login dan layar antrean |
| NFR-PER-01 | Efisiensi kinerja | Waktu respons halaman daftar pada 10.000 kunjungan | Kurang dari 500 ms di sisi basis data untuk 95 persen kueri | Pengukuran awal pada 1.429 kunjungan dan 39.108 baris audit: TTFB median 80 sampai 110 ms untuk 7 halaman (satu pengguna, satu mesin). Pada 10.000 kunjungan belum diukur. Hasil di `docs/TESTING.md` bagian 4.3, metode ukur bagian 6 |
| NFR-PER-02 | Efisiensi kinerja | Ukuran JS awal | Kurang dari 130 kB First Load per rute, kecuali layar antrean publik (kurang dari 180 kB) | Terukur: 103 sampai 121 kB untuk rute staf, 174 kB untuk layar antrean |
| NFR-USA-01 | Kegunaan | Antarmuka responsif 375 sampai 1920 px tanpa gulir horizontal | Nol gulir horizontal | Terukur pada login dan layar antrean di 375 dan 1280 px |
| NFR-USA-02 | Kegunaan, aksesibilitas | Label terlihat pada semua isian, target sentuh minimal 44 px, fokus terlihat, dukung `prefers-reduced-motion` | Lihat `docs/UX.md` | Dirancang dan ditinjau. Audit WCAG formal dengan pembaca layar belum dilakukan |
| NFR-MNT-01 | Kemudahan pemeliharaan | Tipe statis, lint tanpa peringatan, migrasi terurut | `tsc` dan `eslint` nol galat dan nol peringatan | Terukur: lolos |
| NFR-MNT-02 | Kemudahan pemeliharaan | Kueri relasi PostgREST tidak rusak oleh perubahan skema | Setiap embed cocok dengan tepat satu FK | Diuji otomatis (`tests/unit/embeds.test.ts`) |
| NFR-POR-01 | Portabilitas | Dapat dijalankan di Vercel, Docker, atau Node mandiri | Build `standalone` | Build berhasil. Deploy nyata belum dilakukan |
| NFR-COM-01 | Kompatibilitas data | Kode diagnosis mengikuti ICD-10 | Kode dari master | 60 kode contoh. Daftar lengkap perlu diimpor (lihat 8) |
| NFR-PRV-01 | Privasi | Layar publik tanpa data pribadi | Hanya kode antrean dan nama poli | Terverifikasi pada fungsi `queue_display()` |

## 5. Antarmuka dan data

### 5.1 Antarmuka pengguna
Bahasa Indonesia, tombol berawalan kata kerja, konfirmasi bernama untuk tindakan merusak, keadaan kosong dengan tindakan lanjutan, validasi saat isian ditinggalkan. Rincian di `docs/UX.md`.

### 5.2 Antarmuka eksternal
Supabase Auth (email dan kata sandi), Supabase Storage (dua bucket privat), PostgREST untuk kueri, RPC untuk aturan bisnis. Tidak ada integrasi pihak ketiga lain pada v1.0.

### 5.3 Model data
26 tabel, 46 relasi, 46 indeks tambahan. Lihat `docs/ERD.md` (dihasilkan otomatis dari migrasi).

### 5.4 Penomoran dokumen

| Dokumen | Format | Contoh |
|---|---|---|
| Rekam medis | RM-nnnnnn | RM-000001 |
| Kunjungan | KJ-YYYYMMDD-nnnn | KJ-20261114-0001 |
| Resep | RX-YYYYMMDD-nnnn | RX-20261114-0001 |
| Order lab | LAB-YYYYMMDD-nnnn | LAB-20261114-0001 |
| Tagihan | INV-YYYYMMDD-nnnn | INV-20261114-0001 |
| Pembayaran | PAY-YYYYMMDD-nnnn | PAY-20261114-0001 |
| Antrean | Awalan poli + nnn | A-001 |

## 6. Log asumsi dan ambiguitas

Sumber hanya memuat enam butir ringkas. Keputusan berikut diambil dan dapat diubah.

| ID | Ambiguitas | Keputusan | Dampak bila salah |
|---|---|---|---|
| A-01 | Tumpukan teknologi README (React, Yii2, Node, PostgreSQL) berbeda dari permintaan | Ikuti permintaan: Next.js, TypeScript, Supabase | Tidak ada, enam modul tetap sama |
| A-02 | "Manajemen antrean" tidak menjelaskan mode | Antrean per poli per hari, bukan satu antrean global | Mengubah satu fungsi dan format kode |
| A-03 | Format EMR tidak ditentukan | SOAP, tanda vital terstruktur, ICD-10, tidak memakai HL7 FHIR | Perlu lapisan pemetaan bila bridging dibutuhkan |
| A-04 | Peran pengguna tidak disebut | Tujuh peran pada 2.2, satu peran per akun | Perubahan peran ada di enum dan RLS |
| A-05 | Asuransi dan BPJS di billing | Penjamin punya persentase tanggungan tetap. Tidak ada klaim elektronik | Klaim sebenarnya memerlukan modul tersendiri |
| A-06 | Stok farmasi | Satu lokasi, tanpa batch dan kedaluwarsa | Kedaluwarsa perlu tabel batch |
| A-07 | Kapan tagihan boleh dibayar | Setelah kunjungan selesai dan tidak ada resep atau lab tertunda | Aturan di satu fungsi (`record_payment`) |
| A-08 | Pembatalan dan retur pembayaran | Tidak tersedia dari aplikasi, pembayaran bersifat final | Retur memerlukan alur persetujuan |
| A-09 | Pemakaian layar antrean | Halaman publik tanpa login, tanpa nama pasien | Bila nama diperlukan, harus ada otorisasi perangkat |
| A-10 | Zona waktu | Semua hari kerja dihitung WIB | Rumah sakit di WITA atau WIT perlu mengganti konstanta |
| A-11 | Data contoh | Data referensi (poli, penjamin, tarif, tes, obat, 60 ICD-10) bersifat contoh, bukan tarif resmi | Wajib ditinjau sebelum dipakai |
| A-12 | Bahasa | Antarmuka Indonesia, istilah teknis umum tetap Inggris | Internasionalisasi belum disiapkan |

## 7. Matriks keterlacakan

Test DB berada di `tests/db/flow.test.ts` (32 test) dan `tests/db/smoke.test.ts` (1). Test unit berada di `tests/unit/` (35 test). Kolom Kode menunjuk modul utama.

| Requirement | Kode | Bukti test |
|---|---|---|
| FR-AUTH-01..02 | `app/actions/auth.ts`, `lib/supabase/middleware.ts` | Smoke peramban dan curl (7 rute dialihkan) |
| FR-AUTH-03 | `lib/rbac.ts`, `lib/action.ts`, migrasi 003 | DB: access control (6 test), unit: tabel akses |
| FR-AUTH-04..05 | `app/actions/admin.ts` | Ditinjau pada kode, belum ada test otomatis |
| FR-REG-01..03 | `lib/schemas.ts`, `app/actions/patients.ts` | DB: lets registration create patients, rejects invalid NIK. Unit: skema pasien |
| FR-REG-05 | `app/actions/patients.ts`, migrasi 003 (storage) | Belum diuji di Supabase nyata |
| FR-REG-06..09 | `register_visit()` | DB: registration and queue (7 test) |
| FR-QUE-01..03 | `register_visit()`, `update_visit_status()` | DB: issues sequential queue numbers, cancels a visit |
| FR-QUE-04..05 | `components/features/queue-board.tsx`, `queue_display()` | DB: queue board for anon. Peramban: pesan koneksi terputus |
| FR-EMR-01..04 | `ensure_encounter()`, `guard_encounter_update()` | DB: examination flow (4 test) |
| FR-EMR-05..07 | trigger guard, `lib/allergy.ts` | DB: adds diagnosis, procedure, prescription and lab order. Unit: allergy matching (3) |
| FR-EMR-10 | `finalize_encounter()` | DB: cannot finalize without diagnosis, finalizes and locks |
| FR-PHA-02..04 | `dispense_prescription()`, `adjust_stock()` | DB: pharmacy (3 test) |
| FR-LAB-02..05 | `save_lab_result()`, `complete_lab_order()` | DB: flags results, blocks doctors. Unit: parseNumber (11), labFlag |
| FR-BIL-01..06 | `recalc_invoice()`, `record_payment()`, `invoice_blockers()` | DB: billing (5 test) |
| FR-RPT-01..02 | `dashboard_stats()`, `report_summary()` | DB: summarizes dashboard and report data |
| FR-RPT-03 | `lib/csv.ts` | Unit: csv export (2) |
| FR-ADM-04 | `private.audit_row()` | DB: limits audit logs to admin, records audit trail |
| NFR-MNT-02 | seluruh `select()` dengan embed | `tests/unit/embeds.test.ts`, dibuktikan sensitif dengan embed palsu |

Bagian yang hanya terbukti lewat tinjauan kode (belum ada test otomatis atau uji di Supabase nyata) ditandai terbuka pada `docs/TESTING.md` bagian 5.

## 8. Keterbatasan yang diketahui dan di luar lingkup

1. Belum diuji terhadap proyek Supabase nyata. Skema, fungsi, RLS diuji pada PostgreSQL (PGlite) yang meniru peran dan `auth.uid()` Supabase. Perilaku PostgREST, Auth, dan Storage nyata belum diverifikasi.
2. Integrasi BPJS, Satu Sehat, LIS belum ada (di luar lingkup A-03, A-05).
3. Daftar ICD-10 hanya 60 kode contoh. Daftar lengkap (sekitar 14.000 kode WHO) perlu diimpor.
4. Tarif, obat, dan tes laboratorium adalah data contoh (A-11).
5. Tidak ada Content-Security-Policy. Perlu disusun sesuai domain Supabase penerapan.
6. Tidak ada pembatasan laju percobaan masuk di aplikasi. Mengandalkan batas laju Supabase Auth.
7. Tidak ada tanda tangan elektronik pada finalisasi. Finalisasi dicatat dengan identitas akun dan cap waktu pada audit.
8. Tidak ada pembatalan atau retur pembayaran dari aplikasi (A-08).
9. Pengumuman suara bergantung pada dukungan Web Speech API peramban dan interaksi pengguna.
10. Aksesibilitas dirancang mengacu WCAG 2.2 AA tetapi belum diaudit dengan pembaca layar.
