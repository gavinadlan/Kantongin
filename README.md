# Kantongin

[![CI](https://github.com/gavinadlan/Kantongin/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/gavinadlan/Kantongin/actions/workflows/ci.yml)

Aplikasi pencatat keuangan (iOS, Android, web/PWA) dengan scan struk, patungan, dan saran hemat.
Dokumen pendukung: `docs/PROJECT_STRUCTURE.md` (struktur dan alur teknis), `docs/DESIGN.md` (arah desain, warna, tipografi),
`assets/brand/BRAND.md` (logo), dan PRD (dokumen terpisah).

## Status kerangka ini

| Bagian | Status |
| --- | --- |
| Login / daftar (email + kata sandi) | Siap |
| Dompet, kategori, catat transaksi, hapus (ketuk transaksi, lalu konfirmasi) | Siap |
| Beranda: saldo, pemasukan/pengeluaran bulan ini, kategori terbesar | Siap |
| Budget per kategori: atur per bulan, progres di Beranda, peringatan di 80% dan 100%, salin dari bulan lalu | Siap + 10 unit test |
| Logika patungan (rata, persen, nominal, per item, penyederhanaan utang) | Siap + unit test |
| Skema database + RLS | Siap (`supabase/migrations/0001_init.sql`) |
| Migrasi patungan (`0002_patungan.sql`: buat/gabung grup, pengeluaran bersama, tamu, realtime) | Siap (sudah dijalankan) |
| Migrasi nama anggota (`0003_member_names.sql`: nama sesama anggota grup tanpa membuka tabel profil) | Siap (sudah dijalankan) |
| Migrasi izin patungan (`0004_group_permissions.sql`: ubah/hapus pengeluaran hanya pencatat atau pembuat grup, pelunasan bisa dibatalkan) | Siap (sudah dijalankan) |
| Migrasi scan struk (`0005_receipts.sql`: bucket foto struk privat, kuota scan harian) | Siap (sudah dijalankan) |
| Migrasi tautkan tamu ke akun (`0007_claim_guest.sql`: gabungkan tamu dengan akunnya, utang dan porsi ikut pindah; uji: `supabase/tests/claim_guest.sql`) | Siap (dijalankan pengguna) |
| Migrasi pengerasan patungan (`0006_group_hardening.sql`: pengeluaran dan pelunasan hanya lewat fungsi, cegah pelunasan ganda; uji: `supabase/tests/group_hardening.sql`) | Siap (sudah dijalankan) |
| Patungan: API + realtime (`src/features/groups/api.ts`), daftar/buat/gabung grup, kode undangan + Bagikan, tautan `group/join/<kode>`, detail grup (anggota, tamu, tautkan tamu ke akun, pengeluaran, saldo, Tandai lunas), form pengeluaran bersama (rata, persen, nominal), form pengeluaran bersama per item (pajak, service, diskon), hapus pengeluaran (ketuk pengeluaran, lalu konfirmasi), batalkan pelunasan (ketuk riwayat pelunasan, lalu konfirmasi) | Siap + unit test |
| Desain "kartun tegas" (garis tepi tebal, bayangan keras, kartu warna cerah, tab bawah pil kuning), Beranda baru dengan sapaan dan kartu ringkasan, sidebar di layar lebar; `docs/DESIGN.md` | Siap; semua layar sudah ditata ulang dan dicek di web (360 sampai 1280, terang dan gelap); perlu dicek di HP |
| Tampilan terang/gelap/otomatis di Pengaturan, tersimpan di perangkat; latar layar putih, palet biru | Siap + unit test |
| Scan struk: Edge Function `scan-receipt` (Gemini, model bawaan `gemini-3.5-flash-lite` lewat secret `GEMINI_MODEL`; cek model baru dengan `scripts/gemini-probe.mjs`, lihat `docs/PLAN.md` Fase B) | Sudah di-deploy dan diuji di proyek asli (200 dan 409) + unit test |
| Scan struk: layar kamera/galeri (`app/scan/camera.tsx`) dan periksa hasil (`app/scan/review.tsx`), tombol Scan struk di Beranda dan Catat transaksi | Siap + unit test; belum dicoba di HP |
| Scan struk: isian layar periksa tersimpan otomatis, Simpan sebagai transaksi (satu pengeluaran sebesar total, tidak bisa ganda), daftar "Struk belum disimpan" di Beranda, hapus struk beserta fotonya (B6) | Siap + unit test; belum dicoba di HP |
| Evaluasi akurasi scan (B8): `scripts/scan-eval.sql` di SQL Editor, hasil ke `docs/scan-eval.md` | Alat hitung siap; menunggu 30 struk nyata. Durasi (`raw_result.timing`) tercatat setelah `scan-receipt` di-deploy ulang |
| Lupa kata sandi: tautan reset lewat email, layar `reset-password` (web dan HP) | Siap + unit test; perlu Redirect URLs di Supabase, belum dicoba di HP |
| Hapus akun (`0008_delete_account.sql`, Edge Function `delete-account`, Pengaturan > Hapus akun; uji: `supabase/tests/delete_account.sql`) | Siap, diuji di Supabase lokal; menunggu migrasi dan deploy di proyek asli |
| Kirim masukan di Pengaturan (email lewat `EXPO_PUBLIC_FEEDBACK_EMAIL`) | Siap + unit test |
| Ping anti-pause Supabase gratis (`.github/workflows/keepalive.yml`, tiap 3 hari) | Siap; perlu dua secret GitHub |
| Insight | Belum (Fase D di `docs/PLAN.md`) |
| Pemeriksaan otomatis (CI): cek tipe, unit test, export web, tes SQL | Siap (run pertama hijau) |
| Offline-first (SQLite + sync) | Belum; saat ini wajib online |

## Menjalankan

### 1. Siapkan Supabase (gratis)
1. Buat proyek di https://supabase.com.
2. Buka **SQL Editor**, lalu jalankan berkas di `supabase/migrations/` satu per satu sesuai nomor (`0001_init.sql`, `0002_...`, dan
   seterusnya): tempel isinya, lalu **Run**. `0001` cukup dijalankan sekali; berkas lain aman dijalankan ulang.
   Jika ada error, kirim pesan errornya agar bisa diperbaiki.
3. Untuk development, matikan konfirmasi email: **Authentication > Providers > Email > Confirm email: off**.
4. Salin **Project URL** dan **anon public key** dari **Project Settings > API**.

### 2. Isi environment
```bash
cp .env.example .env
# isi EXPO_PUBLIC_SUPABASE_URL dan EXPO_PUBLIC_SUPABASE_ANON_KEY
# opsional: EXPO_PUBLIC_FEEDBACK_EMAIL (alamat penerima tombol Kirim masukan)
```

### 3. Jalankan di HP
```bash
npm install
npx expo start
```
Pasang **Expo Go** di HP (Play Store / App Store), lalu pindai QR dari terminal.
HP dan laptop harus satu Wi-Fi. Untuk web: tekan `w` atau `npm run web`.

Setelah mengubah `.env`, mulai ulang dengan `npx expo start -c`.

## Cara kerja budget
- Budget disimpan per kategori per bulan di tabel `budgets` (tidak perlu SQL tambahan).
- Pengeluaran yang dihitung adalah transaksi berjenis pengeluaran yang punya kategori, pada periode bulan berjalan.
- Saat mencatat pengeluaran, form menampilkan sisa budget dan memberi peringatan bila akan mencapai 80% atau melewati batas.

## Patungan
- Buat grup di tab **Patungan**, lalu bagikan kode undangan. Teman yang punya akun bergabung lewat kode atau tautan;
  teman tanpa akun ditambahkan sebagai tamu.
- Cara bagi: rata, persen, nominal, atau per item (dengan pajak, service, dan diskon). Porsi dihitung aplikasi dalam rupiah bulat,
  dan jumlah porsi selalu sama dengan total tagihan.
- Saldo dan saran pelunasan dihitung dari pengeluaran dan pelunasan yang belum dihapus atau dibatalkan.
- Izin dikunci di database (`0004`): pengeluaran hanya bisa diubah atau dihapus pencatatnya atau pembuat grup; pelunasan hanya bisa
  dibatalkan pencatatnya, pihak yang terlibat, atau pembuat grup. Setelah `0006`, pengeluaran dan pelunasan hanya bisa dibuat lewat
  fungsi database yang memeriksa angka, dan pelunasan yang melebihi utang (mis. ditandai dari dua HP sekaligus) ditolak.
- Tautan undangan yang dibuka sebelum masuk akan kembali ke undangan itu setelah masuk.

### Uji dengan dua akun
1. Buka aplikasi di web dengan dua profil browser (atau satu jendela biasa dan satu jendela penyamaran), lalu daftar akun A dan B.
2. A: tab Patungan > **Buat grup**, buka grup itu, lalu **Bagikan** atau salin kode undangan.
3. B: tab Patungan > **Gabung dengan kode** (atau buka tautan undangan).
4. A: **+ Tambah pengeluaran** > **Per item**, dibayar A. Contoh: Nasi goreng 50.000 (A dan B), Es teh 10.000 (B), pajak 6.000,
   diskon 1.000. Pratinjau: total 65.000, porsi A 27.083, porsi B 37.917. **Simpan**.
   B melihatnya tanpa memuat ulang halaman, dan jumlah saldo semua anggota 0.
5. B: **Tandai lunas** pada saran pelunasan B. Saldo B dan A menjadi lunas di kedua layar.
6. Akun ketiga (C) yang bukan anggota tidak melihat grup itu.

## Perintah berguna
```bash
npm run typecheck   # cek tipe TypeScript
npm test            # unit test (logika uang dan patungan)
npm run check       # cek tipe + unit test sekaligus
npx expo export --platform web   # build PWA ke folder dist/
```

## Pemeriksaan otomatis
Setiap push dan pull request diperiksa GitHub Actions (`.github/workflows/ci.yml`): pasang dependensi dengan `npm ci`, cek tipe,
unit test, dan export web dengan nilai Supabase palsu. Job **Tes SQL** menjalankan semua migrasi dan `supabase/tests/*.sql` di
Supabase lokal sementara milik runner, tidak pernah di proyek Supabase asli (manual: `scripts/run-sql-tests.sh`, setelah `supabase start`). Untuk melihat hasilnya, buka tab **Actions** di GitHub, pilih run terbaru,
lalu klik langkah bertanda merah untuk membaca lognya. Sebelum push, jalankan `npm run check` untuk cek tipe dan unit test di laptop.

### Keepalive (Supabase paket gratis)
Proyek gratis di-pause setelah sekitar seminggu tanpa aktivitas. `.github/workflows/keepalive.yml` mengirim satu permintaan baca ke
REST API tiap 3 hari, hanya dengan kunci publik. Tambahkan dua secret sekali saja:
1. Supabase Dashboard > **Project Settings > API Keys**: salin **Project URL** dan **Publishable key** (`sb_publishable_...`; proyek lama:
   **anon public**). Jangan pakai secret key atau service_role.
2. GitHub repo > **Settings > Secrets and variables > Actions > New repository secret**:
   `SUPABASE_URL` = Project URL, lalu `SUPABASE_PUBLISHABLE_KEY` = publishable key.
3. Tab **Actions** > **Keepalive Supabase** > **Run workflow**. Run hijau dengan log `HTTP 200` berarti siap.

Run merah berarti secret salah atau proyek sudah ter-pause (pulihkan di Dashboard). Di repo publik, GitHub mematikan jadwal setelah
60 hari tanpa aktivitas repo; aktifkan lagi di tab Actions.

## Akun: lupa kata sandi dan hapus akun
- **Lupa kata sandi**: layar Masuk > **Lupa kata sandi?** > email berisi tautan > layar **Kata sandi baru**. Tautan harus dibuka di
  perangkat yang sama. Supabase hanya mengarahkan ke alamat di **Authentication > URL Configuration > Redirect URLs**; tambahkan:
  `kantongin://**` (aplikasi), `exp://**` (Expo Go saat pengembangan), `http://localhost:8081/**` (web lokal), dan domain PWA nanti.
  Email bawaan Supabase hanya untuk uji dan kuotanya kecil; untuk penguji luar atur SMTP sendiri (`docs/PLAN.md` R2).
- **Hapus akun**: Pengaturan > **Hapus akun** > ketik HAPUS. Edge Function `delete-account` menghapus foto struk, semua data pribadi,
  lalu akun login. Catatan patungan tidak dihapus agar saldo teman tetap benar: pengguna menjadi tamu bernama sama, grup buatannya
  pindah ke anggota berakun yang paling lama bergabung, dan grup yang hanya berisi dia dan tamu ikut terhapus.
  Deploy: `npx supabase functions deploy delete-account --project-ref <ID proyek>` setelah migrasi `0008` dijalankan.

## Build APK untuk dibagikan (Android)
```bash
npm i -g eas-cli
eas login
eas build -p android --profile preview
```
Ganti `bundleIdentifier` / `package` di `app.json` (sekarang `com.example.kantongin`) dengan milik Anda sebelum build.

## Struktur singkat
```
app/            halaman (Expo Router): (auth)/login, (tabs)/* (termasuk budget dan group/[id]), transaction/new, group/new-expense, group/join/[kode]
src/components  komponen UI
src/features    logika per domain: auth, wallets, transactions, groups (split.ts)
src/lib         supabase client, format uang, periode bulanan
supabase/       migrations/ dan functions/ (scan-receipt, delete-account, logika bersama di _shared)
```

## Langkah berikutnya
Rencana kerja lengkap ada di [`docs/PLAN.md`](docs/PLAN.md), ditulis agar bisa dieksekusi agen CLI
(aturan proyek ada di [`AGENTS.md`](AGENTS.md)). Urutan: **Fase A** Patungan, **Fase B** Scan struk,
**Fase C** Offline-first, **Fase D** Insight bulanan. Budget per kategori sudah selesai.
