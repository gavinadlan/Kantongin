import { describe, expect, it } from 'vitest';
import {
  isDuplicateInsert,
  isReceiptDate,
  receiptStatusLabel,
  receiptDraftExtras,
  receiptDraftUpdate,
  receiptTransaction,
  scanErrorMessage,
  targetWidth,
  type ReceiptForm,
} from './logic';
import { reconcileReceipt } from './reconcile';

describe('scanErrorMessage', () => {
  it('berhasil atau sudah diproses = lanjut', () => {
    expect(scanErrorMessage(200)).toBeNull();
    expect(scanErrorMessage(409)).toBeNull();
  });
  it('memetakan balasan scan-receipt', () => {
    expect(scanErrorMessage(429)).toBe('Batas scan hari ini tercapai');
    expect(scanErrorMessage(503)).toBe('Layanan scan sedang penuh, coba lagi nanti atau isi manual');
    expect(scanErrorMessage(422)).toBe('Struk tidak terbaca, isi manual atau foto ulang');
    expect(scanErrorMessage(502)).toBe('Struk tidak terbaca, isi manual atau foto ulang');
  });
  it('jaringan, sesi, dan status lain tetap memberi jalan keluar', () => {
    expect(scanErrorMessage(null)).toMatch(/koneksi/);
    expect(scanErrorMessage(401)).toMatch(/Masuk lagi/);
    expect(scanErrorMessage(500)).toMatch(/isi manual/);
  });
});

it('targetWidth: kecilkan ke 1200, jangan perbesar', () => {
  expect(targetWidth(3024)).toBe(1200);
  expect(targetWidth(1200)).toBeNull();
  expect(targetWidth(900)).toBeNull();
});

it('reconcile di aplikasi: pembulatan sampai Rp100 bukan kesalahan', () => {
  const r = { items: [{ total_price: 50000 }], tax: 5500, serviceCharge: null, discount: null, rounding: null };
  expect(reconcileReceipt({ ...r, total: 55600 }).ok).toBe(true);
  expect(reconcileReceipt({ ...r, total: 55601 })).toEqual({ expectedTotal: 55500, diff: 101, ok: false });
});

const form = (patch: Partial<ReceiptForm> = {}): ReceiptForm => ({
  merchant: ' Warung Bu Sri ',
  date: '2026-11-20',
  items: [
    { id: 'i1', name: ' Nasi goreng ', price: '25.000' },
    { id: 'i2', name: 'Es teh', price: '5.000' },
  ],
  tax: '3.300',
  service: '',
  discount: '1.000',
  rounding: '-300',
  total: '32.000',
  categoryId: 'cat-makan',
  walletId: 'wallet-tunai',
  ...patch,
});

describe('isReceiptDate', () => {
  it('hanya tanggal kalender yang benar', () => {
    expect(isReceiptDate('2026-11-20')).toBe(true);
    expect(isReceiptDate('2024-02-29')).toBe(true);
    expect(isReceiptDate('2026-02-29')).toBe(false);
    expect(isReceiptDate('2026-13-01')).toBe(false);
    expect(isReceiptDate('2026-11-2')).toBe(false);
    expect(isReceiptDate('')).toBe(false);
  });
});

describe('receiptDraftUpdate', () => {
  it('menyimpan isian sebagai rupiah bulat; pembulatan minus dan pilihan di raw_result.draft', () => {
    const raw = { rounding: 200, suggested_category: 'Makanan' };
    const { receipt, items } = receiptDraftUpdate(form(), raw);
    expect(receipt).toEqual({
      merchant: 'Warung Bu Sri',
      receipt_date: '2026-11-20',
      subtotal: 30000,
      tax: 3300,
      service_charge: 0,
      discount: 1000,
      total: 32000,
      raw_result: {
        rounding: 200,
        suggested_category: 'Makanan',
        draft: { rounding: -300, category_id: 'cat-makan', wallet_id: 'wallet-tunai' },
      },
    });
    expect(items).toEqual([
      { id: 'i1', name: 'Nasi goreng', total_price: 25000, sort_order: 0 },
      { id: 'i2', name: 'Es teh', total_price: 5000, sort_order: 1 },
    ]);
    // Hasil asli model tidak ikut berubah.
    expect(raw).toEqual({ rounding: 200, suggested_category: 'Makanan' });
  });
  it('tanggal kosong dihapus, tanggal setengah jadi tidak menimpa yang tersimpan', () => {
    expect(receiptDraftUpdate(form({ date: '' }), null).receipt).toHaveProperty('receipt_date', null);
    expect(receiptDraftUpdate(form({ date: '2026-11-' }), null).receipt).not.toHaveProperty('receipt_date');
  });
  it('mempertahankan kunci lain di raw_result (hasil model, timing); draft lama diganti', () => {
    const raw = {
      total: 33300,
      items: [{ name: 'Roti', total_price: 10000 }],
      timing: { function_ms: 4200 },
      draft: { rounding: 100, category_id: 'lama', wallet_id: 'lama' },
    };
    expect(receiptDraftUpdate(form(), raw).receipt.raw_result).toEqual({
      total: 33300,
      items: [{ name: 'Roti', total_price: 10000 }],
      timing: { function_ms: 4200 },
      draft: { rounding: -300, category_id: 'cat-makan', wallet_id: 'wallet-tunai' },
    });
  });
  it('toko kosong = null, raw_result null tetap dapat draft', () => {
    const { receipt } = receiptDraftUpdate(form({ merchant: '  ', rounding: '' }), null);
    expect(receipt.merchant).toBeNull();
    expect(receipt.raw_result).toEqual({ draft: { rounding: 0, category_id: 'cat-makan', wallet_id: 'wallet-tunai' } });
  });
});

describe('receiptDraftExtras', () => {
  it('sebelum diubah: pembulatan dari model, kategori dari item', () => {
    expect(receiptDraftExtras({ rounding: 200 }, 'cat-item')).toEqual({ rounding: 200, categoryId: 'cat-item', walletId: null });
    expect(receiptDraftExtras(null, null)).toEqual({ rounding: 0, categoryId: null, walletId: null });
  });
  it('setelah disimpan: isian pengguna menang, termasuk pembulatan 0 dan minus', () => {
    const draft = { rounding: -300, category_id: 'cat-makan', wallet_id: 'w1' };
    expect(receiptDraftExtras({ rounding: 200, draft }, 'cat-item')).toEqual({ rounding: -300, categoryId: 'cat-makan', walletId: 'w1' });
    expect(receiptDraftExtras({ rounding: 200, draft: { ...draft, rounding: 0 } }, null).rounding).toBe(0);
  });
  it('bolak-balik simpan lalu buka memberi isian yang sama', () => {
    const { receipt } = receiptDraftUpdate(form(), { rounding: 200 });
    expect(receiptDraftExtras(receipt.raw_result, null)).toEqual({ rounding: -300, categoryId: 'cat-makan', walletId: 'wallet-tunai' });
  });
});

describe('receiptTransaction', () => {
  const now = new Date(2026, 10, 29, 20, 15);
  it('satu pengeluaran sebesar total yang dikoreksi, bukan jumlah item', () => {
    const tx = receiptTransaction(form({ total: '31.500' }), 'r1', 'c1', now);
    expect(tx).toEqual({
      wallet_id: 'wallet-tunai',
      type: 'expense',
      amount: 31500,
      category_id: 'cat-makan',
      merchant: 'Warung Bu Sri',
      note: null,
      occurred_at: new Date(2026, 10, 20, 12).toISOString(),
      receipt_id: 'r1',
      client_id: 'c1',
    });
    expect(Number.isInteger(tx.amount)).toBe(true);
  });
  it('struk hari ini atau tanpa tanggal memakai waktu sekarang', () => {
    expect(receiptTransaction(form({ date: '2026-11-29' }), 'r1', 'c1', now).occurred_at).toBe(now.toISOString());
    expect(receiptTransaction(form({ date: ' ' }), 'r1', 'c1', now).occurred_at).toBe(now.toISOString());
  });
  it('kirim ulang dengan client_id yang sama menghasilkan isi yang sama', () => {
    expect(receiptTransaction(form(), 'r1', 'c1', now)).toEqual(receiptTransaction(form(), 'r1', 'c1', now));
  });
  it('menolak isian yang tidak bisa disimpan dengan pesan jelas', () => {
    expect(() => receiptTransaction(form({ walletId: null }), 'r1', 'c1', now)).toThrow(/Pilih dompet/);
    expect(() => receiptTransaction(form({ total: '' }), 'r1', 'c1', now)).toThrow(/lebih dari 0/);
    expect(() => receiptTransaction(form({ date: '2026-02-30' }), 'r1', 'c1', now)).toThrow(/Tanggal tidak valid/);
  });
  it('kategori boleh kosong, sama seperti Catat transaksi', () => {
    expect(receiptTransaction(form({ categoryId: null }), 'r1', 'c1', now).category_id).toBeNull();
  });
});

it('isDuplicateInsert: client_id ganda dianggap sudah tersimpan, galat lain tidak', () => {
  expect(isDuplicateInsert({ code: '23505' })).toBe(true);
  expect(isDuplicateInsert({ code: '42501' })).toBe(false);
  expect(isDuplicateInsert(null)).toBe(false);
});

it('receiptStatusLabel', () => {
  expect(receiptStatusLabel('failed')).toBe('Tidak terbaca');
  expect(receiptStatusLabel('processing')).toBe('Belum selesai dibaca');
  expect(receiptStatusLabel('needs_review')).toBe('Belum disimpan');
});
