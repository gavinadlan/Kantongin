/** Logika murni scan struk di aplikasi (tanpa impor Supabase/React). */
import { dayKey } from '@/lib/date';
import { fromDb, parseRupiah, parseSignedRupiah } from '@/lib/money';

/** Kode balasan scan-receipt -> pesan untuk pengguna. null = tidak ada masalah (lanjut ke layar periksa). */
export function scanErrorMessage(status: number | null): string | null {
  if (status === null) return 'Scan gagal. Periksa koneksi internet, lalu coba lagi atau isi manual.';
  if (status >= 200 && status < 300) return null;
  // 409: struk ini sudah dibaca sebelumnya; hasilnya tetap bisa diperiksa.
  if (status === 409) return null;
  if (status === 429) return 'Batas scan hari ini tercapai';
  if (status === 503) return 'Layanan scan sedang penuh, coba lagi nanti atau isi manual';
  if (status === 422 || status === 502) return 'Struk tidak terbaca, isi manual atau foto ulang';
  if (status === 401) return 'Sesi Anda berakhir. Masuk lagi, lalu scan ulang.';
  return 'Scan gagal. Coba lagi sebentar lagi atau isi manual.';
}

/** Lebar foto setelah dikecilkan: maks. 1200 px, tidak pernah diperbesar. */
export const MAX_PHOTO_WIDTH = 1200;
export function targetWidth(width: number): number | null {
  return width > MAX_PHOTO_WIDTH ? MAX_PHOTO_WIDTH : null;
}

/** Isian layar periksa struk, apa adanya seperti diketik pengguna. */
export interface ReceiptForm {
  merchant: string;
  /** "YYYY-MM-DD" atau kosong. */
  date: string;
  /** `id` = id baris receipt_items (baris baru diberi UUID oleh layar). */
  items: { id: string; name: string; price: string }[];
  tax: string;
  service: string;
  discount: string;
  /** Boleh minus, mis. "-50". */
  rounding: string;
  total: string;
  categoryId: string | null;
  walletId: string | null;
}

/**
 * Isian yang tidak punya kolom di tabel receipts. Disimpan di `raw_result.draft`, terpisah dari hasil model
 * (kunci lain di raw_result, termasuk `timing`, tidak diubah, agar hasil asli model dan durasi tetap bisa dipakai evaluasi B8).
 */
export interface ReceiptDraftExtras {
  rounding: number;
  category_id: string | null;
  wallet_id: string | null;
}

type RawResult = Record<string, unknown> & { rounding?: number | null; draft?: ReceiptDraftExtras };

/** Tanggal kalender yang benar dalam format "YYYY-MM-DD". */
export function isReceiptDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
}

/** Isian form -> baris `receipts` (yang diubah) dan `receipt_items`. Tanggal yang belum lengkap tidak menimpa tanggal tersimpan. */
export function receiptDraftUpdate(form: ReceiptForm, raw: RawResult | null) {
  const items = form.items.map((i, sort_order) => ({ id: i.id, name: i.name.trim(), total_price: parseRupiah(i.price), sort_order }));
  const date = form.date.trim();
  const draft: ReceiptDraftExtras = {
    rounding: parseSignedRupiah(form.rounding),
    category_id: form.categoryId,
    wallet_id: form.walletId,
  };
  return {
    receipt: {
      merchant: form.merchant.trim() || null,
      ...(date === '' ? { receipt_date: null } : isReceiptDate(date) ? { receipt_date: date } : {}),
      subtotal: items.reduce((sum, i) => sum + i.total_price, 0),
      tax: parseRupiah(form.tax),
      service_charge: parseRupiah(form.service),
      discount: parseRupiah(form.discount),
      total: parseRupiah(form.total),
      raw_result: { ...raw, draft },
    },
    items,
  };
}

/** Pembulatan, kategori, dan dompet saat struk dibuka: isian tersimpan bila ada, kalau tidak hasil model. */
export function receiptDraftExtras(raw: RawResult | null, itemCategoryId: string | null) {
  const d = raw?.draft;
  return {
    rounding: fromDb(d ? d.rounding : raw?.rounding),
    categoryId: d ? d.category_id : itemCategoryId,
    walletId: d?.wallet_id ?? null,
  };
}

/**
 * Isian form -> SATU transaksi pengeluaran. amount = total dibayar (sudah dikoreksi pengguna).
 * Tanggal struk jadi jam 12.00 waktu lokal (aman dari geser hari); struk hari ini atau tanpa tanggal memakai waktu sekarang.
 * `clientId` dibuat sekali per layar, jadi kirim ulang memakai id yang sama (lihat isDuplicateInsert).
 */
export function receiptTransaction(form: ReceiptForm, receiptId: string, clientId: string, now = new Date()) {
  const amount = parseRupiah(form.total);
  const date = form.date.trim();
  if (!form.walletId) throw new Error('Pilih dompet dulu. Belum punya dompet? Buat di Beranda.');
  if (amount <= 0) throw new Error('Isi total dibayar lebih dari 0.');
  if (date !== '' && !isReceiptDate(date)) throw new Error('Tanggal tidak valid. Tulis seperti 2026-11-26, atau kosongkan untuk hari ini.');
  const [y, m, d] = date.split('-').map(Number);
  const occurredAt = date === '' || dayKey(now) === date ? now : new Date(y, m - 1, d, 12);
  return {
    wallet_id: form.walletId,
    type: 'expense' as const,
    amount,
    category_id: form.categoryId,
    merchant: form.merchant.trim() || null,
    note: null,
    occurred_at: occurredAt.toISOString(),
    receipt_id: receiptId,
    client_id: clientId,
  };
}

/** Insert ditolak karena client_id sudah ada = kiriman sebelumnya sudah tersimpan, bukan gagal. */
export function isDuplicateInsert(error: { code?: string } | null): boolean {
  return error?.code === '23505';
}

/** Status struk yang belum jadi transaksi, untuk daftar di Beranda. */
export function receiptStatusLabel(status: string): string {
  if (status === 'failed') return 'Tidak terbaca';
  if (status === 'processing') return 'Belum selesai dibaca';
  return 'Belum disimpan';
}
