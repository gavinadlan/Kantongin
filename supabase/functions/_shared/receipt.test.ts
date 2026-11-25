import { describe, expect, it } from 'vitest';
import { buildPrompt, matchCategory, parseLimit, parseReceipt, receiptWarnings, reconcileReceipt } from './receipt';

const base = { items: [{ name: 'Nasi', total_price: 15000 }], total: 15000 };

describe('parseReceipt', () => {
  it('mengisi nilai kosong dan membulatkan uang', () => {
    const r = parseReceipt({ items: [{ name: ' Nasi ', quantity: 2, total_price: 30000.4 }], total: 30000.4 })!;
    expect(r.total).toBe(30000);
    expect(r.items[0]).toEqual({ name: 'Nasi', quantity: 2, unit_price: 15000, total_price: 30000 });
    expect([r.tax, r.date, r.merchant]).toEqual([null, null, null]);
  });
  it('jumlah tidak valid menjadi 1, jumlah pecahan dipertahankan', () => {
    const q = (quantity: number) => parseReceipt({ ...base, items: [{ name: 'A', quantity, total_price: 1 }] })!.items[0].quantity;
    expect([q(0), q(-2), q(0.001), q(0.25), q(1e9)]).toEqual([1, 1, 1, 0.25, 1]);
  });
  it('diskon minus menjadi positif, pembulatan boleh minus', () => {
    const r = parseReceipt({ ...base, discount: -500, rounding: -50 })!;
    expect([r.discount, r.rounding]).toEqual([500, -50]);
  });
  it('tanggal yang tidak ada di kalender menjadi null', () => {
    expect(parseReceipt({ ...base, date: '2026-11-25' })!.date).toBe('2026-11-25');
    expect(parseReceipt({ ...base, date: '2026-02-30' })!.date).toBeNull();
    expect(parseReceipt({ ...base, date: '25/11/2026' })!.date).toBeNull();
    expect(parseReceipt({ ...base, date: '2026-99-99' })!.date).toBeNull();
  });
  it('menolak bukan struk dan bentuk yang salah', () => {
    for (const raw of [null, 'x', [], {}, { items: [], total: 0 }, { ...base, total: -1 }, { ...base, total: '15.000' },
      { ...base, total: 1e15 }, { ...base, tax: -1 }]) {
      expect(parseReceipt(raw)).toBeNull();
    }
  });
});

describe('reconcileReceipt', () => {
  const input = { items: [{ total_price: 50000 }, { total_price: 10000 }], tax: 6000, serviceCharge: null, discount: 1000, rounding: null };
  it('pas, selisih kecil, selisih besar', () => {
    expect(reconcileReceipt({ ...input, total: 65000 })).toEqual({ expectedTotal: 65000, diff: 0, ok: true });
    expect(reconcileReceipt({ ...input, total: 65100 }).ok).toBe(true);
    expect(reconcileReceipt({ ...input, total: 64899 })).toEqual({ expectedTotal: 65000, diff: -101, ok: false });
  });
  it('menghitung service dan pembulatan', () => {
    expect(reconcileReceipt({ ...input, serviceCharge: 3000, rounding: -50, total: 67950 }).diff).toBe(0);
  });
});

it('receiptWarnings', () => {
  const w = (extra: object) => receiptWarnings(parseReceipt({ ...base, ...extra })!);
  expect(w({ date: '2026-11-25' })).toEqual([]);
  expect(w({ service_charge: 1000, total: 16000, date: '2026-11-25' })).toEqual([]);
  expect(w({ total: 20000 })).toEqual(['total_mismatch', 'no_date']);
  expect(w({ items: [], date: '2026-11-25' })).toEqual(['no_items']);
});

it('matchCategory', () => {
  const list = [{ id: '1', name: 'Makan & Minum' }];
  expect(matchCategory(' makan & minum ', list)).toBe('1');
  expect(matchCategory('Lainnya', list)).toBeNull();
  expect(matchCategory(null, list)).toBeNull();
});

it('parseLimit', () => {
  expect([undefined, '', 'abc', '-1', '0', '25'].map(parseLimit)).toEqual([10, 10, 10, 10, 0, 25]);
});

it('buildPrompt menyisipkan kategori sebagai JSON', () => {
  expect(buildPrompt(['A "x"', 'B'])).toContain('["A \\"x\\"","B"]');
});
