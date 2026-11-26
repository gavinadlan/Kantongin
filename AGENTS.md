# Kantongin: panduan untuk agen CLI

Aplikasi pencatat keuangan pribadi (iOS, Android, web/PWA) dengan scan struk, patungan, dan saran hemat.
Bahasa antarmuka dan komentar: **Bahasa Indonesia**. Nama kode (variabel, fungsi, file): Inggris.

**Rencana kerja ada di `docs/PLAN.md`.** Baca file itu sebelum mulai. Kerjakan berurutan, satu fase per sesi,
dan centang kotak langkah di sana setelah selesai. Latar produk ada di PRD (dokumen terpisah); struktur folder
awal di `docs/PROJECT_STRUCTURE.md`.

## Stack
- Expo SDK 58 (React Native 0.88 + TypeScript strict), Expo Router (halaman = file di `app/`), TanStack Query, Zustand, Zod.
- Supabase: PostgreSQL + Auth + Storage + Realtime + Edge Functions (Deno). Klien: `@supabase/supabase-js`.
- Alias impor `@/` menunjuk ke `src/`.

## Perintah
```bash
npm install
npx expo start -c          # jalankan dev server (QR untuk Expo Go, tekan w untuk web)
npm run typecheck          # tsc --noEmit
npm test                   # vitest (logika murni)
CI=1 npx expo export --platform web --output-dir /tmp/kantongin-web   # cek bundle; hapus hasilnya
node scripts/gemini-probe.mjs <foto.jpg>   # uji model Gemini (env GEMINI_API_KEY, GEMINI_MODEL); dijalankan pengguna, lihat docs/PLAN.md Fase B
```
Model scan bawaan: `gemini-3.5-flash-lite` (secret `GEMINI_MODEL`). `gemini-3.8-flash` membalas 503/timeout lewat API gratis.

## Peta kode
```
app/                     layar (Expo Router): (auth)/login, (tabs)/* dengan stack (home)/ = Beranda + budget dan
                         (groups)/ = Patungan + group/[id]; transaction/new, group/* (form, gabung) di luar tab
src/components/ui.tsx    komponen UI dasar (Screen, Card, Button, Input, Chip, ProgressBar, ...)
src/constants/theme.ts   warna terang/gelap, useTheme()
src/features/<domain>/   logika per domain: auth, wallets, transactions, budgets, groups (split.ts)
src/lib/                 supabase.ts, money.ts (format/parse rupiah), date.ts (periode bulanan)
src/types/database.ts    tipe tabel tulisan tangan
supabase/migrations/     SQL bernomor; functions/ untuk Edge Functions
```
Pola yang sudah ada dan harus diikuti: hooks TanStack Query di `src/features/<domain>/api.ts`,
logika murni yang bisa diuji di `logic.ts` / `split.ts` (tanpa impor Supabase/React), komponen tampilan terpisah,
halaman di `app/` hanya merakit.

## Catatan Expo Router 58
- Layar detail yang harus tetap menampilkan tab bawah/sidebar ditaruh di **stack di dalam tab** (`app/(tabs)/(home)/_layout.tsx`,
  `app/(tabs)/(groups)/_layout.tsx`), bukan sebagai tab tersembunyi `href: null`: di Router 58 tab tersembunyi yang dibuka
  dialihkan ke tab pertama.
- Tab bar kustom menerima `emitter` dan `navigateToTab`, bukan `navigation` (lihat `pressTab` di `src/components/TabBar.tsx`).
- Header wajib punya `headerStyle.backgroundColor` dan `fontFamily` (pakai `headerOptions()`), kalau tidak iOS memakai header
  transparan dan font sistem.
- `node_modules` diinstal dengan `--legacy-peer-deps` (bentrok peer opsional `@expo/ui` dari expo-router).

## Aturan wajib (jangan dilanggar)
1. **Uang = bilangan bulat rupiah** di sisi aplikasi. Jangan pakai float untuk hitungan uang. Nilai `NUMERIC` dari
   database bisa datang sebagai string: selalu lewatkan ke `fromDb()` di `src/lib/money.ts`. Tampilkan dengan `formatRupiah()`.
2. **Keamanan data**: semua tabel memakai Row Level Security. Jangan menonaktifkan RLS dan jangan memakai
   service-role key di aplikasi. Variabel `EXPO_PUBLIC_*` terlihat publik; rahasia (mis. `GEMINI_API_KEY`) hanya
   boleh jadi *secret* Edge Function (`supabase secrets set`). Jangan pernah mencetak, men-commit, atau menaruh
   rahasia di kode. `.env` tidak boleh di-commit.
3. **Angka dihitung kode/SQL, bukan LLM.** Model bahasa hanya menulis narasi atau mengekstrak teks dari gambar,
   dan hasil ekstraksi selalu dikonfirmasi pengguna sebelum disimpan.
4. **Hapus = soft delete** (`deleted_at`) pada tabel yang punya kolom itu. Kueri baca harus menyaring `deleted_at is null`.
5. **Idempotensi**: transaksi membawa `client_id` (UUID dari aplikasi) agar kirim ulang tidak menggandakan data.
6. **Migrasi**: jangan mengubah `0001_init.sql` (sudah dijalankan pengguna). Perubahan skema = berkas baru bernomor
   (`0002_...sql`, `0003_...sql`), idempoten bila bisa (`if not exists`, `create or replace`).
   Agen **tidak punya akses ke Supabase pengguna**. Setelah membuat migrasi, **berhenti** dan minta pengguna
   menjalankannya di Supabase SQL Editor, lalu menunggu konfirmasi sebelum menulis kode yang bergantung padanya.
   Jangan menjalankan `supabase db push` sebelum riwayat migrasi diperbaiki (lihat catatan di `docs/PLAN.md`).
7. **Teks antarmuka Bahasa Indonesia**, ringkas, tanpa jargon teknis. Pesan error harus memberi tahu apa yang bisa dilakukan pengguna.
8. Fitur yang tidak jalan di web (kamera, SQLite) harus punya jalur cadangan atau pesan jelas, bukan crash.

## Definisi selesai (untuk setiap langkah/fase)
- `npm run typecheck` bersih dan `npm test` lulus; logika baru yang murni punya unit test.
- `expo export --platform web` berhasil (menangkap kesalahan impor/bundle).
- Bagian kode yang bergantung pada migrasi atau Edge Function dijelaskan cara mengujinya secara manual.
- README bagian "Status" diperbarui dan kotak langkah di `docs/PLAN.md` dicentang.
- Tidak ada rahasia, `console.log` berisi data keuangan, atau file sementara yang tertinggal.

## Batas kerja
Agen tidak bisa: menjalankan SQL di Supabase pengguna, men-deploy Edge Function tanpa login Supabase CLI,
membuat API key, atau menguji di HP fisik. Untuk hal-hal itu, tulis instruksi langkah demi langkah untuk pengguna,
lalu berhenti dan tunggu.
