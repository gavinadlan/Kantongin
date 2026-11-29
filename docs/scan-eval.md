# Evaluasi akurasi scan struk (B8)

Target PRD: minimal **80%** struk disimpan dengan koreksi **paling banyak 2 field**, dan waktu foto sampai form terisi
(persentil 90) **di bawah 8 detik**. Model saat diukur: `gemini-3.5-flash-lite` (secret `GEMINI_MODEL`).

## Cara menghitung
1. Scan minimal 30 struk nyata lewat aplikasi (minimarket, restoran dengan service, struk kusam, struk panjang), periksa,
   lalu **Simpan sebagai transaksi**. Hanya struk berstatus `confirmed` yang dihitung.
2. Supabase > SQL Editor: tempel seluruh isi `scripts/scan-eval.sql`, lalu Run. Query hanya membaca (satu `select`).
3. Salin semua baris kolom `md` ke bagian "Hasil" di bawah, menggantikan placeholder. Isi juga tanggal dan model.

SQL Editor melewati RLS, jadi struk confirmed dari semua akun ikut dihitung. Kolom Toko berisi nama toko dari struk;
hapus kolom itu sebelum commit bila tidak ingin nama toko masuk repo.

## Definisi
Hasil model = `receipts.raw_result` (keluaran Gemini yang sudah divalidasi Edge Function: uang bulat, nama di-trim, tanggal
tidak valid jadi null). Versi akhir = kolom `receipts`, baris `receipt_items`, dan `raw_result.draft`, seperti disimpan layar periksa.

| Field | Dihitung dikoreksi bila |
| --- | --- |
| toko | `merchant` berbeda (setelah trim; kosong = null; huruf besar/kecil dihitung) |
| tanggal | `date` berbeda dari `receipt_date` |
| total | `total` berbeda |
| pajak, service, diskon | nilai berbeda (null dari model = 0) |
| pembulatan | `rounding` model berbeda dari `raw_result.draft.rounding` (null = 0) |
| jumlah item | banyaknya item berbeda (dihitung 1, berapa pun item yang ditambah atau dihapus) |
| item | tiap item yang diubah nama dan/atau harganya dihitung 1 (`item xN`) |

Item dicocokkan sebagai multiset (nama persis + harga), bukan per urutan, agar menghapus satu item di tengah tidak membuat item
sesudahnya terhitung berubah. Contoh: model membaca 4 item, pengguna menghapus 1 dan mengubah harga 1, maka "jumlah item" 1 dan "item x1".

- **Koreksi** = jumlah semua field di atas. Kategori dan dompet tidak dihitung (pilihan pengguna, bukan bacaan struk).
- **Total cocok** = total bacaan model sama dengan jumlah transaksi yang tersimpan (jumlah di `transactions` dengan `receipt_id` itu).
- Struk yang gagal dibaca lalu diisi manual (`raw_result` tanpa hasil model) tampil dengan koreksi `-` dan dihitung **tidak memenuhi**
  target, agar persentase tidak terlihat lebih baik dari kenyataan.
- **Durasi** = `raw_result.timing.function_ms` bila ada (lihat di bawah); persentil 90 memakai `percentile_cont(0.9)` (interpolasi).

## Mencatat durasi
`claim()` di `supabase/functions/scan-receipt/index.ts` menyimpan `raw_result: { ...r, timing: { function_ms: Date.now() - started } }`
(2026-11-29). Tanpa migrasi dan tanpa mengubah perilaku lain. Layar periksa menyimpan `{ ...raw_result, draft }`, jadi `timing` dan
hasil model tetap utuh (dites di `src/features/receipts/logic.test.ts`); `useConfirmReceipt` hanya mengubah `status` dan
`error_message`. Query membaca `raw_result.timing.function_ms`.

**Berlaku setelah fungsi di-deploy ulang.** Struk yang dibaca sebelum itu tetap tanpa durasi (`-`) dan tidak ikut persentil 90.
Rentang yang diukur: dari setelah permintaan divalidasi (sesi dan `receipt_id`) sampai hasil siap disimpan, yaitu cek struk, kuota,
unduh foto, Gemini (termasuk satu kali coba ulang), dan validasi. Penyimpanan item sesudahnya tidak termasuk (biasanya singkat).

Catatan: angka ini waktu di Edge Function (unduh foto + Gemini + simpan), belum termasuk mengecilkan dan mengunggah foto di HP.
Bila target 8 detik harus diukur dari foto diambil, tambahkan nanti waktu dari aplikasi (mis. `timing.client_ms` lewat simpan draft).

## Hasil
Tanggal ukur: _(belum diukur)_ · Model: `gemini-3.5-flash-lite` · Jumlah struk: _(belum ada)_

- Struk confirmed: **_(belum ada)_**
- Disimpan dengan koreksi <= 2 field: **_(belum ada)_**; target PRD >= 80%.
- Total cocok (bacaan model = jumlah transaksi): _(belum ada)_
- Persentil 90 durasi: _(belum ada)_; target PRD < 8 detik.

| No | Tanggal scan | Toko | Koreksi | Field dikoreksi | Total cocok | Durasi |
| ---: | --- | --- | ---: | --- | --- | ---: |
| _(belum ada data)_ | | | | | | |

## Kesimpulan dan langkah berikutnya
_(Diisi setelah hasil ada.)_ Bila di bawah target: lihat field yang paling sering dikoreksi, perbaiki prompt
(`buildPrompt` di `supabase/functions/_shared/receipt.ts`) atau coba model yang lebih kuat (cek dulu dengan
`scripts/gemini-probe.mjs`, lihat `docs/PLAN.md` Fase B), lalu ukur ulang dengan struk baru.
