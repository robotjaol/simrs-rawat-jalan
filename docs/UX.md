# Panduan UX SIMRS Rawat Jalan

Antarmuka dipakai di meja kerja, bukan dilihat sekali. Prioritasnya ialah kecepatan baca, kesalahan input yang murah dipulihkan, dan status klinis yang tidak ambigu. Aturan berikut diterapkan pada kode dan dapat ditinjau.

## 1. Prinsip yang diterapkan

| Prinsip | Penerapan | Lokasi |
|---|---|---|
| Label selalu terlihat | Setiap isian punya `<label>` terhubung. Placeholder hanya contoh format | `components/form.tsx` |
| Validasi saat isian ditinggalkan | Galat muncul saat blur, hilang saat pengguna mengetik. Pesan dari server mengisi kembali nilai yang sudah diketik | `useFieldState` |
| Tombol berawalan kata kerja | "Simpan perubahan", "Daftarkan kunjungan", "Serahkan obat". Tidak ada "OK" atau "Kirim" | seluruh halaman |
| Konfirmasi bernama untuk tindakan merusak | Dialog menyebut objek: "Hapus jadwal dr. Arief hari Senin?" dengan tombol bernama "Hapus jadwal" | `ConfirmAction` |
| Pesan galat tidak menyalahkan dan memberi jalan | "Periksa koneksi lalu coba masuk lagi" | `lib/action.ts` (`dbMessage`), `app/actions/auth.ts` |
| Keadaan kosong yang dapat ditindaklanjuti | Judul, penjelasan, dan aksi lanjutan | `components/ui/empty-state.tsx` |
| Status tidak bergantung warna | Chip selalu berisi teks ("Menipis", "Tinggi") selain warna | `StatusChip`, `lib/status.ts` |
| Target sentuh 44 px | Input dan tombol `min-h-11` | `components/ui/button.tsx` |
| Gerak minimal | `prefers-reduced-motion` mematikan animasi | `app/globals.css` |
| Cetak | Stylesheet cetak untuk kwitansi menyembunyikan navigasi | `app/globals.css` |
| Tipografi satu keluarga | Figtree, angka tabular pada kolom jumlah | `app/globals.css` |
| Responsif 375 sampai 1920 px | Navigasi menjadi laci pada layar kecil, tabel dapat digulir di dalam wadahnya | `components/layout/app-shell.tsx` |

## 2. Pola halaman

| Pola | Dipakai pada |
|---|---|
| Daftar dengan pencarian dan paginasi | Pasien, kunjungan, resep, stok, order lab, tagihan, pengguna, master, audit |
| Detail dengan kartu | Pasien, pemeriksaan, resep, order lab, tagihan |
| Formulir satu kolom atau dua kolom | Pasien, kunjungan, obat, pengguna, master |
| Papan status | Antrean petugas dan layar antrean publik |
| Dasbor | Dashboard per peran, laporan |

## 3. Pertimbangan klinis pada antarmuka

1. Alergi pasien tampil di ringkasan pasien dan di formulir resep. Konflik alergi memerlukan konfirmasi eksplisit, bukan sekadar peringatan yang dapat diabaikan.
2. Tanda vital di luar batas diberi penanda warna dan teks. Ambang berada di `lib/clinical.ts` dan diuji unit, sehingga perubahan ambang terlihat dalam diff.
3. Setelah encounter final, semua isian dikunci dan antarmuka menampilkan keadaannya, bukan membiarkan pengguna mengisi lalu gagal.
4. Layar antrean publik tidak memuat nama pasien (privasi) dan dirancang dengan huruf besar untuk dibaca dari jarak jauh. Keterbacaan pada layar ruang tunggu sungguhan belum diuji.

## 4. Batasan

Audit aksesibilitas formal (pembaca layar, axe-core, uji keyboard menyeluruh) belum dilakukan. Kontras dan struktur label dirancang mengacu WCAG 2.2 AA, tetapi belum diverifikasi dengan alat. Lihat `docs/TESTING.md` bagian 4.
