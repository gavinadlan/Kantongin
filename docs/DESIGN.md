# Kantongin: arah desain

**Palet (2026-11-25):** biru seperti contoh desain pengguna (kartu sapaan biru tua, tinta biru gelap), dengan latar layar putih atas permintaan pengguna. Logo tetap
warna merek (tosca + Kuning Koin); `assets/brand/BRAND.md` tidak berubah.

Gaya "kartun tegas" (neo-brutalist yang ramah), mengikuti contoh desain dari pengguna (2026-11-25): kartu warna cerah,
garis tepi tinta tebal, bayangan keras bergeser ke kanan bawah tanpa blur, sudut membulat besar, sapaan hangat di Beranda.
Logo dan warna merek tetap dari `assets/brand/BRAND.md` (logo tidak diberi garis tepi atau bayangan).

## Token (`src/constants/theme.ts`)

| Nama | Terang | Gelap | Peran |
| --- | --- | --- | --- |
| `bg` | `#FFFFFF` | `#061826` | latar layar (putih; kartu putih dibedakan oleh garis tepi dan bayangan) |
| `card` | `#FFFFFF` | `#10292A` | kartu, input |
| `text` | `#0B2534` | `#E6F1F8` | teks |
| `muted` | `#4E6461` | `#9DB3AF` | keterangan |
| `outline` | `#0B2534` | `#6E93AA` | garis tepi tebal (2 px, `strokeWidth`) |
| `shadow` | `#0B2534` | `#000000` | bayangan keras |
| `heroBg` / `onHero` | `#0E6BA3` / putih | `#0D5C8D` / putih | kartu sapaan Beranda (putih di biru tua 5,8:1) |
| `yellow` | `#FFC233` | sama | tab/menu aktif, chip terpilih, kartu Pengeluaran, tombol utama mode gelap |
| `aqua`, `mint`, `sky`, `peach` | `#5EDFCF`, `#CDF3EC`, `#A9D9F2`, `#FFD9C7` | mint/peach sedikit lebih gelap | kartu ringkasan, pil status |
| `onTile` | `#0B2534` | sama | teks di atas kartu berwarna, di mode gelap juga |
| `badge` | `#FFFFFF` | sama | latar lingkaran ikon, pil, kotak logo |
| `accent` | `#1C86C8` | `#4DB3F0` | progres utama, cincin fokus (bukan teks kecil; 3,6:1 di latar, 4,0:1 di putih) |

Pemasukan, pengeluaran, peringatan: `income`, `expense`, `warn` (tidak berubah).

## Mode terang/gelap
Pengaturan → Tampilan: Otomatis (ikut perangkat, bawaan), Terang, atau Gelap. Tersimpan di perangkat (`src/features/appearance/`,
zustand + AsyncStorage). Semua komponen membaca mode lewat `useColorMode()`/`useTheme()` di `theme.ts`, bukan `useColorScheme()`
langsung; status bar ikut mode ini.

## Bentuk
- Kartu: garis tepi 2 px, radius 20 (kartu utama 24), bayangan `4px 4px 0` (`surface()`, `hardShadow()` di `ui.tsx`).
  `boxShadow` butuh arsitektur baru React Native (bawaan Expo SDK 58) dan didukung web.
- Tombol utama: latar tinta, teks putih (mode gelap: kuning, teks tinta), radius 14, tinggi 52. Tombol sekunder (`ghost`):
  putih bertepi tebal dengan bayangan 3 px. Tombol teks tanpa garis.
- Input: putih, tepi 2 px tinta, fokus biru. Chip: pil bertepi tebal; terpilih kuning.
- Progres: lintasan putih bertepi tebal, isi warna status; progres utama biru dengan titik Kuning Koin di ujung.
- `Section`: judul 22 px di atas, isinya di dalam kartu putih. `Tile`: kartu ringkasan berwarna dengan ikon di lingkaran putih
  (`IconBadge`) dan angka besar. `Pill`: status kecil dengan titik warna.
- Tab bawah: kartu putih melayang bertepi tebal; tab aktif pil kuning bertepi tebal (`TabBar.tsx`). Sidebar layar lebar memakai
  pil yang sama.

## Tipografi
Poppins 700 untuk judul layar (30 px), angka besar (44 px) dan angka kartu; Poppins 600 untuk judul bagian (22 px); Inter untuk isi
(15 px) dan label (13 px). Angka tabular. Sentence case, tanpa huruf kapital semua.

## Beranda
1. Kartu sapaan (biru tua): tanggal panjang, "Selamat pagi/siang/sore/malam, <nama depan>" (`greetingFor`, `firstName`
   di `src/lib/date.ts`), simbol logo di kotak putih, pil "N transaksi bulan ini" dan status budget (aman / hampir habis / terlampaui /
   Atur budget).
2. Kartu utama putih: sisa budget bulan ini (atau total saldo bila belum ada budget), progres, Catat transaksi + Atur budget.
3. Judul bulan, lalu 2 × 2 kartu ringkasan: Pemasukan (mint), Pengeluaran (kuning), Total saldo (biru muda; atau Budget belum
   diatur), Transaksi (aqua).
4. Struk belum disimpan (hanya bila ada struk scan yang gagal atau ditinggalkan; ketuk membuka layar periksa), Dompet,
   Pengeluaran terbesar, Budget per kategori sebagai `Section`.

Layar lebar (>= 1024): sidebar kiri; kolom kiri sapaan + kartu utama (lengket), kolom kanan sisanya.

## Transaksi
1. Dua `Tile` tanpa ikon (Pemasukan mint, Pengeluaran kuning), lalu chip Semua / Pengeluaran / Pemasukan.
2. Satu `Card` putih per tanggal (`groupByDay`, `dayLabel`); baris = `IconBadge` (mint pemasukan, peach pengeluaran, biru muda
   transfer; `categoryIcon`), kategori + catatan dan dompet, jumlah. Hanya pemasukan yang berwarna; pengeluaran tinta dengan "-".
3. Ketuk baris membuka konfirmasi hapus di kartu yang sama. Tombol tambah bulat kuning (`AddTransactionButton`)
   di header; di layar lebar melayang di luar kolom. Tidak pernah di atas daftar, agar tidak menutupi jumlah uang.

## Patungan (daftar grup)
Kartu ajakan biru muda (Buat grup, Gabung dengan kode), lalu satu kartu per grup: `InitialBadge` (kuning, aqua, biru muda, mint
bergilir menurut urutan), nama, jumlah anggota, `Pill` saldo Anda (`balancePill`: menerima, membayar (peach), Lunas). Layar lebar: ajakan di kiri, daftar di kanan.

## Detail grup
Saldo Anda: kartu mint (menerima), peach (membayar), atau biru muda (lunas). Saran pelunasan: satu baris per transfer, jumlah 22 px,
tombol kecil (`Button small`, 44 px). Anggota: `InitialBadge round`, tamu memakai `Pill` "Tamu". Kode undangan di kartu kuning.

## Budget
Satu kartu per kategori yang sudah diatur; peach bila terlampaui (teks dan isi progres tinta). Pengedit di kartu putih di bawahnya.
Kategori yang belum diatur: daftar ringkas di satu `Section`.

## Form
Pilihan dua arah memakai `Segmented` (terpilih kuning bertepi tebal). Jumlah uang memakai `AmountInput` (kartu putih, Poppins 700 32 px,
"Rp" kecil). Pratinjau porsi patungan di `Card` mint. Simpan `primary` lebar penuh di akhir form.

## Login, gabung grup, Pengaturan, Insight
Login: logo, judul, lalu form di `HeroCard` dengan `Segmented` Masuk/Daftar. Gabung grup: kode di kartu kuning (jadi isian bila kode
salah), lalu Gabung. Pengaturan: kartu profil, `Section` Aplikasi, Keluar (ghost, teks merah). Insight: kartu biru muda "Segera hadir".

## Layout
Breakpoint dan aturan dalam/luar shell tidak berubah: compact < 640 (penuh, tab bawah), medium 640–1023 (kolom 600 di tengah),
expanded >= 1024 (sidebar 232, isi maks. 600 atau 1040 untuk layar dua kolom). Form di luar shell maks. 560, login/gabung grup 440.

## Prinsip
- Satu angka utama per layar; warna cerah untuk kartu ringkasan, putih untuk daftar dan form.
- Teks di kartu berwarna selalu tinta; teks putih hanya di kartu sapaan biru tua.
- Fokus keyboard selalu terlihat: cincin 2 px, biru di latar layar dan kartu putih, tinta di kartu berwarna, putih di kartu sapaan
  (`RingContext` di `ui.tsx`, diisi otomatis oleh `Card`/`HeroCard` ber-`color`). Umpan balik tekan: opacity 0,85 + skala 0,98 (tanpa skala bila "kurangi gerakan").
- Gerak hanya satu: progres utama terisi saat layar dibuka.

## Belum
- Pengecekan di HP (Android dan iOS, terang dan gelap) oleh pengguna: UI4-8 di `docs/PLAN.md`.
