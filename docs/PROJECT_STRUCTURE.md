# Kantongin: Struktur Proyek & Setup Awal

Stack: Expo (React Native + TypeScript) · Supabase · Edge Functions (Deno/TypeScript)

## 1. Struktur Folder (monorepo sederhana)

```
kantongin/
├── app/                          # Expo Router (halaman = file)
│   ├── _layout.tsx               # Root layout, provider (Query, Auth, Theme)
│   ├── (auth)/
│   │   ├── login.tsx
│   │   └── register.tsx
│   ├── (tabs)/
│   │   ├── _layout.tsx           # Bottom tab
│   │   ├── index.tsx             # Beranda / dashboard
│   │   ├── transactions.tsx      # Daftar transaksi
│   │   ├── groups.tsx            # Daftar grup patungan
│   │   ├── insights.tsx          # Insight & saran hemat
│   │   └── settings.tsx
│   ├── transaction/
│   │   ├── new.tsx               # Form tambah/edit transaksi
│   │   └── [id].tsx
│   ├── scan/
│   │   ├── camera.tsx            # Ambil foto struk
│   │   └── review.tsx            # Review hasil ekstraksi sebelum simpan
│   ├── group/
│   │   ├── [id].tsx              # Detail grup, saldo, daftar pengeluaran
│   │   ├── new-expense.tsx       # Tambah pengeluaran bersama
│   │   ├── split-items.tsx       # Pilih item per orang (by_item)
│   │   └── join/[code].tsx       # Deep link undangan
│   └── budget/
│       └── index.tsx
│
├── src/
│   ├── components/               # UI reusable (Button, Card, AmountInput, CategoryPicker, Chart)
│   ├── features/                 # Logika per fitur (satu folder = satu domain)
│   │   ├── transactions/         # hooks, queries, schema validasi
│   │   ├── wallets/
│   │   ├── budgets/
│   │   ├── receipts/             # upload, panggil scan, mapping hasil
│   │   ├── groups/               # split calculator, simplify debts
│   │   └── insights/
│   ├── db/
│   │   ├── local.ts              # SQLite lokal (offline)
│   │   ├── migrations.ts
│   │   └── sync.ts               # Sync lokal <-> Supabase (delta by updated_at)
│   ├── lib/
│   │   ├── supabase.ts           # Client Supabase
│   │   ├── money.ts              # format Rupiah, parsing, pembulatan
│   │   ├── date.ts               # periode bulanan (month_start_day)
│   │   └── notifications.ts
│   ├── store/                    # Zustand (state UI/ringan)
│   ├── types/
│   │   └── database.ts           # Tipe hasil generate dari Supabase
│   └── constants/                # warna, ikon kategori, konfigurasi
│
├── supabase/
│   ├── migrations/
│   │   └── 0001_init.sql         # = schema.sql
│   ├── functions/
│   │   ├── scan-receipt/         # Foto -> JSON terstruktur (Vision LLM)
│   │   ├── generate-insights/    # Hitung angka + narasi saran hemat
│   │   ├── join-group/           # Validasi invite_code lalu tambah anggota
│   │   ├── send-reminders/       # Pengingat utang & budget (terjadwal)
│   │   └── _shared/              # util bersama (auth, cors, rate limit)
│   ├── seed.sql                  # data contoh untuk development
│   └── config.toml
│
├── assets/                       # ikon, splash, font
├── docs/
│   ├── PRD.md
│   └── architecture.md
├── .github/workflows/ci.yml      # lint + typecheck + test
├── app.json                      # konfigurasi Expo
├── eas.json                      # profil build (development / preview / production)
├── .env.example
├── package.json
└── tsconfig.json
```

## 2. Setup Awal (semua gratis)

```bash
# 1. Buat proyek Expo
npx create-expo-app@latest kantongin --template default
cd kantongin

# 2. Dependensi inti
npx expo install expo-router expo-camera expo-image-picker expo-image-manipulator \
  expo-sqlite expo-notifications expo-secure-store expo-linking expo-localization
npm i @supabase/supabase-js @tanstack/react-query zustand zod date-fns
npm i react-native-gifted-charts react-native-svg   # grafik

# 3. Supabase CLI (lokal + deploy)
npm i -D supabase
npx supabase init
npx supabase start                       # DB lokal via Docker (opsional)
npx supabase db push                     # terapkan migrations ke project cloud
npx supabase gen types typescript --project-id <ID> > src/types/database.ts

# 4. Jalankan di HP (install Expo Go dari store)
npx expo start
```

`.env.example`
```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
# Hanya di sisi server (Supabase secrets), JANGAN masuk ke app:
# ANTHROPIC_API_KEY=
```

Simpan API key LLM sebagai **secret Edge Function** (`supabase secrets set ANTHROPIC_API_KEY=...`). Aplikasi tidak pernah memegang key tersebut.

## 3. Alur Teknis Fitur Utama

**Scan struk**
1. `expo-camera`/`image-picker` ambil foto → `expo-image-manipulator` kompres (lebar ±1200px, JPEG 0.7).
2. Upload ke Storage `receipts/{user_id}/{receipt_id}.jpg`, buat baris `receipts` status `processing`.
3. Panggil Edge Function `scan-receipt` → cek batas harian di `ai_usage` → kirim gambar ke Vision LLM → balikan JSON (merchant, tanggal, item, pajak, total, kategori).
4. Simpan ke `receipts` + `receipt_items`, status `needs_review`.
5. Layar `scan/review` menampilkan form terisi; user koreksi lalu konfirmasi → jadi `transactions` (atau `shared_expenses` jika dari grup).

**Patungan**
1. Pengeluaran dibuat dengan `paid_by` + metode bagi → `expense_splits` dihitung di `features/groups/split.ts`.
2. Mode `by_item`: item dari struk → `item_assignments`; pajak/service/diskon dibagi proporsional terhadap subtotal tiap orang; porsi tiap orang dihitung persis lalu dibulatkan sekali (sisa rupiah ke sisa bagi terbesar; bila seri, ke pembayar).
3. Saldo dari view `group_member_balances`; penyederhanaan utang dihitung di klien dengan algoritma greedy.
4. Realtime: subscribe perubahan `shared_expenses` & `settlements` per grup.

**Insight & saran hemat**
1. Job terjadwal (Supabase Cron) memanggil `generate-insights` tiap akhir bulan dan on-demand.
2. Fungsi menghitung angka lewat SQL (total per kategori, selisih vs bulan lalu, rata-rata 3 bulan, anomali).
3. Ringkasan angka dikirim ke LLM hanya untuk menulis narasi dan saran; hasil disimpan di `insights`.
4. Aturan penting: angka selalu dari SQL, LLM tidak boleh menghitung sendiri.

**Offline-first sync**
- Semua tulis ke SQLite lokal dulu, dengan `client_id` (UUID dibuat di app).
- Saat online: push perubahan lokal (upsert by `client_id`), lalu pull baris dengan `updated_at` > waktu sync terakhir.
- Hapus = soft delete (`deleted_at`). Konflik: *last write wins* berdasarkan `updated_at`.

## 4. Konvensi
- TypeScript strict, validasi input dengan Zod.
- Uang: jangan pakai `float` di JS untuk perhitungan penting; simpan dalam satuan rupiah bulat (integer) di sisi app, konversi saat kirim ke `NUMERIC`.
- Satu fitur = satu folder di `src/features`; halaman di `app/` hanya merakit komponen.
- Commit: Conventional Commits (`feat:`, `fix:`, `chore:`).
- Branch: `main` (stabil) ← `dev` ← `feat/*`.
- Test: Vitest/Jest untuk logika murni (split calculator, simplify debts, parser struk, periode bulanan), karena ini bagian yang paling rawan bug uang.

## 5. Profil Build (`eas.json`)
- `development`: dev client untuk uji fitur native.
- `preview`: APK untuk dibagikan langsung ke teman (Android).
- `production`: AAB untuk Play Store / IPA untuk App Store (nanti).
- Web/PWA: `npx expo export --platform web`, deploy ke Vercel/Cloudflare Pages.
