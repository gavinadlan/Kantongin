# Kantongin: panduan logo

## 1. Logo
- **Ide**: dompet yang sekaligus balon chat ("Dompet Ngobrol"), artinya uang yang dibicarakan bareng. Ekor balon
  menyambung ke fitur patungan; kancing koin kuning jadi satu titik warna yang gampang diingat.
- **Versi**:

| Versi | File | Dipakai untuk |
|---|---|---|
| Horizontal (utama) | `logo/kantongin-horizontal.svg` | header web, dokumen, presentasi |
| Tumpuk | `logo/kantongin-stacked.svg` | layar pembuka, poster, ruang persegi |
| Simbol | `logo/kantongin-symbol.svg` | avatar, ikon, stiker (≥ 32 px) |
| Simbol kecil | `logo/kantongin-symbol-small.svg` | favicon dan ikon 16–32 px (celah dan kancing lebih besar) |
| Tulisan saja | `logo/kantongin-wordmark.svg` | bila simbol sudah tampil di dekatnya |
| Latar gelap | `logo/kantongin-horizontal-reversed.svg` | tulisan putih di latar tinta/gelap |
| Satu warna | `*-black.svg`, `*-white.svg`, `*-mono-0e9f8e.svg` | cetak satu warna, stempel, emboss |
| Ikon aplikasi | `logo/kantongin-symbol-app-icon.svg`, `../icon.png` dst. | iOS, Android, PWA |

- PNG siap pakai ada di `png/`, set ikon web/PWA di `web/` (lihat `web/head-snippet.html`).

## 2. Ruang kosong
Sisakan ruang kosong minimal **1 × tinggi celah kancing** (bagian putih berbentuk kapsul di sisi kanan dompet,
± 1/4 tinggi simbol) di semua sisi logo. Ruang ini ikut membesar dan mengecil bersama logo.

## 3. Ukuran minimum
| Versi | Layar | Cetak |
|---|---|---|
| Horizontal | lebar 96 px | lebar 25 mm |
| Tumpuk | lebar 64 px | lebar 18 mm |
| Simbol | 32 px (di bawah itu pakai simbol kecil, sampai 16 px) | 6 mm |

## 4. Warna
| Nama | HEX | RGB | CMYK (perkiraan) | Peran |
|---|---|---|---|---|
| Tosca Kantong | `#0E9F8E` | 14 159 142 | 91 0 11 38 | warna utama simbol, latar ikon |
| Kuning Koin | `#FFB020` | 255 176 32 | 0 31 87 0 | hanya untuk kancing koin dan aksen kecil |
| Tinta | `#0B2B2A` | 11 43 42 | 74 0 2 83 | tulisan, latar gelap |
| Putih | `#FFFFFF` | 255 255 255 | 0 0 0 0 | latar, simbol di atas tosca |

Pasangan yang disetujui: warna penuh di putih · simbol putih + koin kuning di atas tosca · warna penuh dengan tulisan
putih di atas tinta · hitam di putih · putih di foto gelap yang tenang.

Catatan aksesibilitas: tosca di atas putih punya kontras 3,3 : 1, cukup untuk grafik dan teks besar/tebal, tetapi
**jangan dipakai untuk teks isi kecil** di aplikasi. Untuk teks kecil pakai Tinta (15 : 1). Kuning Koin jangan
dipakai sebagai warna teks di latar putih.

Kode CMYK di atas hasil konversi otomatis; minta bukti cetak dari percetakan sebelum cetak dalam jumlah besar.

## 5. Tipografi
- Tulisan "kantongin" dibangun dari **Poppins Bold** (lisensi SIL Open Font License, aman untuk logo), huruf kecil,
  jarak huruf dirapatkan sedikit (−12/1000 em), lalu diubah jadi kurva. Jangan mengetik ulang nama dengan font.
- Untuk judul di aplikasi/web: Poppins SemiBold/Bold. Teks isi: Inter atau font sistem.

## 6. Jangan
Jangan menarik/memipihkan logo · jangan mengganti warna di luar palet · jangan memutar · jangan menambah bayangan,
garis tepi, gradasi, atau efek · jangan memindah/mengubah ukuran bagian lockup · jangan memindah kancing koin ke sisi
lain atau menghapus ekor balon · jangan menaruh di latar ramai tanpa wadah.

## 7. Catatan penyerahan
- Master: SVG di `logo/` (tanpa teks hidup, tanpa gambar raster). Semua file lolos `svg_audit.py` dari skill
  logo-design (skor 97–100).
- Sudah diuji: ukuran 16/24/32/64 px, satu warna, latar gelap, ikon aplikasi, mockup (kartu, web, tab browser,
  profil sosial, kartu nama). Lihat `presentation/kantongin-presentation.html`.
- Belum: pengecekan merek dagang. Cek nama dan logo di PDKI (pdki-indonesia.dgip.go.id) dan pencarian gambar terbalik
  sebelum dipakai publik. File PDF/EPS untuk percetakan belum dibuat (perlu Illustrator/Inkscape).
