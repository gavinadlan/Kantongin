# Kantongin: arah desain

Prinsip editorial/Swiss diterjemahkan ke aplikasi keuangan: kertas lapang, satu angka besar per layar, huruf display rapat,
sedikit warna, garis tipis sebagai pemisah. Logo dan palet dari `assets/brand/BRAND.md`.

## Token warna (`src/constants/theme.ts`)

| Nama | Terang | Gelap | Peran |
| --- | --- | --- | --- |
| Kertas (`bg`) | `#F4F7F6` | `#071A19` | latar layar, putih-kehijauan tipis (bukan krem) |
| Lembar (`card`) | `#FFFFFF` | `#0E2524` | kartu utama (hero) dan input |
| Tinta (`text`) | `#0B2B2A` | `#E8F1EF` | teks, tombol utama, chip terpilih, ikon |
| Redup (`muted`) | `#566B67` | `#93AAA6` | keterangan, label |
| Garis (`border`) | `#DCE5E3` | `#1F3B39` | pemisah daftar dan bagian (dekoratif) |
| Garis tegas (`lineStrong`) | `#788C88` | `#5E7975` | tepi input, tombol sekunder, chip (komponen, >= 3:1) |
| Tosca (`accent`) | `#0E9F8E` | `#2CC7B2` | satu hal penting per layar: progres budget; juga cincin fokus |
| Koin (`coin`) | `#FFB020` | `#FFB020` | logo, dan satu titik per layar: ujung progres budget, atau di dekat ekor balon hero bila tanpa progres; tidak untuk teks |

Pemasukan `#15803D`/`#4ADE80`, pengeluaran `#B42318`/`#F87171`, peringatan `#B54708`/`#FBBF24`.

Kontras (dihitung skrip WCAG, rasio terhadap latar):

| Pasangan | Terang | Gelap |
| --- | --- | --- |
| Tinta di kertas / di lembar | 13,98 / 15,07 | 15,60 / 13,95 |
| Redup di kertas / di lembar | 5,27 / 5,68 | 7,29 / 6,53 |
| Tombol utama (teks di atas latar tombol) | putih di Tinta 15,07 | Tinta gelap `#071A19` di `#E8F1EF` 15,60 |
| Garis tegas di kertas / di lembar (non-teks) | 3,30 / 3,56 | 3,82 / 3,41 |
| Tosca di kertas / di lembar (non-teks) | 3,06 / 3,30 | 8,47 / 7,58 |
| Pemasukan, pengeluaran, peringatan di kertas | 4,65 / 6,10 / 5,03 | 9,21 / 5,80 / 9,61 (di lembar) |

Tosca terang hanya 3,1–3,3:1, jadi tidak dipakai untuk teks; cukup untuk progres dan cincin fokus (syarat non-teks 3:1).

## Tipografi

| Peran | Huruf | Ukuran / tinggi baris | Catatan |
| --- | --- | --- | --- |
| Angka utama (`Display`) | Poppins 600 | 44 / 48 | spasi huruf -1, angka tabular |
| Judul layar (`H1`) | Poppins 600 | 28 / 32 | spasi huruf -0,5 |
| Judul bagian (`Heading`) | Poppins 600 | 18 / 24 | |
| Isi (`Body`) | Inter 400, 500, 600 | 15 / 22 | angka tabular di semua teks |
| Keterangan, label | Inter 400/500 | 13 / 18 | sentence case |

Font dimuat di `app/_layout.tsx` (render ditahan sampai siap); bila gagal, font sistem dengan ketebalan yang sama.
Tanpa huruf kapital semua, tanpa eyebrow kecil di atas judul, tanpa kata berwarna di judul, tanpa panah di tombol.

## Layout

Breakpoint (`useBreakpoint` di `src/constants/theme.ts`, dari lebar jendela):

| Nama | Lebar | Navigasi | Isi |
| --- | --- | --- | --- |
| compact | < 640 | tab bawah | satu kolom penuh, padding 16; logo kecil di kolom isi |
| medium | 640–1023 | tab bawah | satu kolom di tengah, maks. 600; logo kecil di kolom isi |
| expanded | >= 1024 | sidebar kiri 232 (logo, lalu menu ikon + label) | rata kiri di samping sidebar; layar dua kolom maks. 1040 (kiri hero 400, lengket saat digulir di web; kanan sisanya), layar lain maks. 600 |

**Dalam shell vs di luar shell.** Shell = navigasi aplikasi (`app/(tabs)`): tab bawah di compact/medium, sidebar di expanded.
Layar detail yang tetap butuh navigasi (Budget `/budget`, detail grup `/group/<id>`) tinggal di dalam `(tabs)` sebagai layar
tersembunyi (`href: null`): sidebar tetap tampil di expanded (menu induk ditandai aktif), tab bawah di compact, tombol kembali di
header compact/medium. Form (Catat transaksi, Pengeluaran bersama), login, dan gabung grup ada di luar shell.
`ShellContext` (disetel `app/(tabs)/_layout.tsx`, true hanya saat sidebar tampil) menentukan `Screen`:

| Posisi | compact | medium | expanded |
| --- | --- | --- | --- |
| Dalam shell | penuh | 600 di tengah | rata kiri di samping sidebar; 600, atau 1040 bila `wide` |
| Di luar shell: form | penuh | 560 di tengah | 560 di tengah, jarak atas 48 |
| Di luar shell: login, gabung grup | penuh | 440 di tengah | 440 di tengah, logo di atas |

Form di web: header modal disembunyikan; judul (H1) dan tombol Tutup di isi; Escape menutup; Enter di isian satu baris menyimpan.
Di lebar >= 640 pasangan isian sebaris (`FieldRow`: Toko + Catatan; Pajak + Service + Diskon); chip tetap membungkus.

Satu kartu hero per layar berbentuk balon chat (radius 24 + ekor kecil di kiri bawah, seperti logo); ini satu-satunya
elemen dekoratif. Sisanya bagian datar dipisah garis tipis dan jarak 24. Teks hero dan teks bagian di bawahnya memakai inset
kiri yang sama (20), jadi tepi kirinya sejajar; garis pemisah tetap selebar kolom. Kartu biasa radius 16, tombol dan input 12,
chip pil. Tanpa bayangan, tanpa gradasi. Menu aktif di sidebar: teks Tinta tebal + penanda tosca 3 px di sisi kiri.

Jumlah uang besar memakai `Money`: "Rp" sekitar 55% ukuran dengan bobot lebih ringan, sejajar baseline, digit tabular.
Umpan balik tekan: opacity 0,85 + skala 0,98 (transisi 100 ms di web; tanpa skala bila "kurangi gerakan").

compact (360) dan medium (768, kolom 600 di tengah):

```
Beranda                                   Detail grup
+--------------------------------+        +--------------------------------+
| [kantongin]          (header)  |        | < Liburan Bali         (header)|
|                                |        |                                |
| +----------------------------+ |        | +----------------------------+ |
| | Sisa budget Oktober 2026   | |        | | Saldo Anda di grup ini     | |
| | Rp1.250.000          (44)  | |        | | Rp45.000             (44)  | |
| | ==========-------   tosca  | |        | | akan Anda terima           | |
| | Terpakai Rp2.050.000       | |        | | [ Tambah pengeluaran ]     | |
| | dari Rp3.300.000           | |        | +----------------------------+ |
| | [ Catat transaksi ]        | |        | -------------------------------|
| +----------------------------+ |        | Saran pelunasan          (18)  |
| -------------------------------|        | Budi membayar Anda   Rp45.000  |
| Dompet                   (18)  |        | [ Tandai lunas ]               |
| Tunai                 Rp…      |        | -------------------------------|
| -------------------------------|        | Saldo anggota                  |
| Oktober 2026                   |        | Budi            harus membayar |
| Pemasukan             Rp…      |        | -------------------------------|
| Pengeluaran           Rp…      |        | Pengeluaran                    |
| -------------------------------|        | Makan malam          Rp135.000 |
| Pengeluaran terbesar           |        | Dibayar oleh Anda   Porsi Anda |
| -------------------------------|        | 12 Okt               Rp45.000  |
| Budget per kategori            |        | ---- Anggota ---- Undang teman |
| [home] [list] [users] [..] [..]|        | (tab bawah)                    |
+--------------------------------+        +--------------------------------+
```

Hero Beranda (semua breakpoint): `[ Catat transaksi ]  Atur budget` sebaris (tombol utama lebar fleksibel + tombol teks).
Kartu hero diakhiri ekor balon di kiri bawah:

```
+----------------------------+
| Sisa budget Oktober 2026   |
| Rp1.250.000                |
| ===========o-------        |   o = titik Kuning Koin di ujung progres
| [ Catat transaksi ] Atur budget
+--\-------------------------+
    v
```

expanded (1280, 2000):

```
+-----------+---------------------------------------------------------------+
| kantongin |  +------------------+     ------------------------------      |
|           |  | Sisa budget ...  |     Dompet                              |
| | Beranda |  | Rp1.250.000      |     Tunai                   Rp…         |
|   Transaksi  | ====o-----       |     ------------------------------      |
|   Patungan|  | [Catat] Atur     |     Oktober 2026                        |
|   Insight |  +--\---------------+     Pemasukan / Pengeluaran             |
|   Pengaturan    (lengket)            ------------------------------      |
|           |                          Pengeluaran terbesar / Budget        |
+-----------+---------------------------------------------------------------+
  232 px      kolom kiri 400            kolom kanan (total isi maks. 1040)
```

Budget (`/budget`), expanded (compact/medium: satu kolom, hero dulu):

```
+-----------+---------------------------------------------------------------+
| kantongin |   Budget Oktober 2026                                         |
|           |  +------------------+     Sudah diatur                        |
| | Beranda |  | Total budget ... |     Makan                    Rp450.000  |
|   ...     |  | Rp3.300.000      |     ==== (4 px, Tinta/kuning/merah)      |
|           |  | ======o----      |     Sisa Rp50.000         dari Rp500.000 |
|           |  | Sisa Rp1.250.000 |     [ 500.000        ] [ Simpan ]  <- pengedit
|           |  | Terpakai Rp…     |     Batal   Hapus budget (merah)         |
|           |  | [Salin budget …] |     ---------------------------------    |
|           |  +--\---------------+     Belum diatur                        |
|           |  Peringatan 80% … (13)    Transportasi                  Atur  |
+-----------+---------------------------------------------------------------+
```

Satu pengedit terbuka sekali, di bawah baris terpilih (seluruh baris bisa ditekan). Lebar >= 640: isian dan Simpan sebaris;
compact: bertumpuk. Enter menyimpan, Escape membatalkan, "Hapus budget" minta konfirmasi di halaman. Saat memuat: rangka garis
abu-abu tanpa animasi.

Detail grup expanded: nama grup (H1) di isi; kiri hero saldo Anda + Tambah pengeluaran; kanan saran pelunasan, saldo anggota, riwayat pelunasan,
pengeluaran, anggota, undang teman. Daftar grup expanded: kiri judul, penjelasan, Buat grup / Gabung; kanan daftar grup.

## Prinsip
- Satu hal utama per layar, paling besar: Beranda = sisa budget bulan ini, detail grup = saldo Anda.
- Satu tosca per layar (progres budget); tombol utama memakai Tinta. Koin kuning hanya di logo.
- Daftar = baris + garis tipis, bukan kartu bertumpuk. Tidak ada kartu di dalam kartu.
- Gerak hanya satu momen terencana: progres budget di Beranda terisi saat layar dibuka (dilewati bila "kurangi gerakan" aktif).
  Respons atas aksi (tekan, buka konfirmasi) tetap; tidak ada animasi masuk antar bagian.
- Di layar lebar logo ada di sidebar, sejajar menu; di layar kecil logo ada di kolom isi, sejajar tepi kiri teks.
- Teks sentence case, kata kerja biasa, layar kosong = satu kalimat ajakan. Info meta di baris terpisah, bukan "A · B · C".
- Fokus keyboard selalu terlihat: cincin tosca 2 px di tombol, chip, dan input.

## Tinjauan diri (yang terlihat bawaan umum, lalu diganti)
- Semua bagian Beranda dibungkus kartu putih seragam dengan label kecil di atasnya → kini satu kartu hero, sisanya bagian datar
  dengan judul 18 px dan garis pemisah.
- Label bagian 13 px tebal abu-abu (efek eyebrow) → judul bagian Poppins 18, label kecil hanya untuk input form.
- Tosca dipakai di tombol, chip terpilih, semua bar, dan tab aktif → tombol dan chip memakai Tinta; tosca hanya progres hero dan fokus.
- Bar persentase di setiap kategori pengeluaran terbesar → dihapus; angka rupiah sudah cukup, bar budget kategori memakai Tinta tipis.
- Emoji sebagai ikon tab → ikon garis Feather.
- Judul "Kantongin" diketik dengan font di login → diganti lockup PNG resmi (aturan logo: jangan mengetik ulang nama).
