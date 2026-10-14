import { describe, expect, it } from 'vitest';
import { allocate, computeBalances, simplifyDebts, splitByItems, splitEqual, splitExact, splitPercent } from './split';

const sum = (s: Record<string, number>) => Object.values(s).reduce((a, b) => a + b, 0);

describe('splitEqual', () => {
  it('membagi habis', () => {
    expect(splitEqual(90000, ['a', 'b', 'c'])).toEqual({ a: 30000, b: 30000, c: 30000 });
  });

  it('sisa pembulatan masuk ke pembayar', () => {
    const r = splitEqual(100000, ['a', 'b', 'c'], 'b');
    expect(sum(r)).toBe(100000);
    expect(r.a).toBe(33333);
    expect(r.c).toBe(33333);
    expect(r.b).toBe(33334);
  });

  it('sisa lebih dari 1 rupiah: dibagi satu-satu, pembayar dulu bila seri', () => {
    expect(splitEqual(101, ['a', 'b', 'c'], 'a')).toEqual({ a: 34, b: 34, c: 33 });
    expect(splitEqual(101, ['a', 'b', 'c'], 'c')).toEqual({ a: 34, b: 33, c: 34 });
  });

  it('pembayar tidak ikut: sisa dibagi satu-satu, total tetap tepat', () => {
    const r = splitEqual(100, ['a', 'b', 'c'], 'z');
    expect(sum(r)).toBe(100);
    expect(Math.max(...Object.values(r)) - Math.min(...Object.values(r))).toBeLessThanOrEqual(1);
  });
});

describe('splitPercent & splitExact', () => {
  it('persen harus 100', () => {
    expect(() => splitPercent(1000, { a: 50, b: 40 })).toThrow();
  });

  it('persen 50/30/20', () => {
    expect(splitPercent(100000, { a: 50, b: 30, c: 20 })).toEqual({ a: 50000, b: 30000, c: 20000 });
  });

  it('persen: sisa ke pecahan terbesar, bukan otomatis ke pembayar', () => {
    // 60% dari 10.001 = 6.000,6 dan 40% = 4.000,4: sisa 1 rupiah ke a walau pembayarnya b.
    expect(splitPercent(10001, { a: 60, b: 40 }, 'b')).toEqual({ a: 6001, b: 4000 });
  });

  it('nominal harus sama dengan total', () => {
    expect(() => splitExact(1000, { a: 400, b: 500 })).toThrow();
    expect(splitExact(1000, { a: 400, b: 600 })).toEqual({ a: 400, b: 600 });
  });
});

describe('splitByItems', () => {
  it('pajak dan service proporsional, total tepat', () => {
    const r = splitByItems({
      items: [
        { price: 60000, assignees: [{ memberId: 'a' }] },
        { price: 40000, assignees: [{ memberId: 'b' }] },
        { price: 30000, assignees: [{ memberId: 'a' }, { memberId: 'b' }] },
      ],
      tax: 13000, // 10%
      serviceCharge: 6500, // 5%
      payerId: 'a',
    });
    expect(r.subtotal).toBe(130000);
    expect(r.grandTotal).toBe(149500);
    expect(sum(r.shares)).toBe(149500);
    // a: 60000 + 15000 = 75000 ; b: 40000 + 15000 = 55000 -> extras 19500 dibagi 75:55
    expect(r.shares.a).toBeGreaterThan(r.shares.b);
  });

  it('diskon mengurangi porsi proporsional', () => {
    const r = splitByItems({
      items: [
        { price: 50000, assignees: [{ memberId: 'a' }] },
        { price: 50000, assignees: [{ memberId: 'b' }] },
      ],
      discount: 10000,
    });
    expect(r.grandTotal).toBe(90000);
    expect(r.shares).toEqual({ a: 45000, b: 45000 });
  });

  it('item tanpa penanggung ditolak', () => {
    expect(() => splitByItems({ items: [{ price: 1000, assignees: [] }] })).toThrow();
  });

  it('dibulatkan sekali per orang dengan sisa terbesar, bukan per item', () => {
    const items = [1, 2, 3].map(() => ({ price: 100, assignees: [{ memberId: 'a' }, { memberId: 'b' }, { memberId: 'c' }] }));
    // Per item akan memberi pembayar 34 + 34 + 34; dibulatkan sekali, tiap orang tepat 100.
    expect(splitByItems({ items, payerId: 'a' }).shares).toEqual({ a: 100, b: 100, c: 100 });
    // Nasi 50.000 (a, b) + Es 10.000 (b) + pajak 6.000 - diskon 1.000: a 27.083,33 dan b 37.916,67.
    const r = splitByItems({
      items: [
        { price: 50000, assignees: [{ memberId: 'a' }, { memberId: 'b' }] },
        { price: 10000, assignees: [{ memberId: 'b' }] },
      ],
      tax: 6000,
      discount: 1000,
      payerId: 'a',
    });
    expect(r.shares).toEqual({ a: 27083, b: 37917 });
  });

  it('sisa seri: pembayar dulu', () => {
    const items = [{ price: 100, assignees: [{ memberId: 'a' }, { memberId: 'b' }, { memberId: 'c' }] }];
    expect(splitByItems({ items, payerId: 'b' }).shares).toEqual({ a: 33, b: 34, c: 33 });
    expect(splitByItems({ items }).shares).toEqual({ a: 34, b: 33, c: 33 });
  });

  it('bobot: dua porsi vs satu porsi', () => {
    const r = splitByItems({
      items: [{ price: 90000, assignees: [{ memberId: 'a', weight: 2 }, { memberId: 'b', weight: 1 }] }],
    });
    expect(r.shares).toEqual({ a: 60000, b: 30000 });
  });
});

describe('allocate', () => {
  it('selalu menjumlah tepat ke total', () => {
    for (const total of [1, 7, 99, 100001, 999999999]) {
      const r = allocate(total, { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1 });
      expect(sum(r)).toBe(total);
    }
  });
});

describe('simplifyDebts & computeBalances', () => {
  it('menyederhanakan rantai A->B->C menjadi A->C', () => {
    // A berutang 10 ke B, B berutang 10 ke C  => saldo: A -10, B 0, C +10
    const t = simplifyDebts({ A: -10000, B: 0, C: 10000 });
    expect(t).toEqual([{ from: 'A', to: 'C', amount: 10000 }]);
  });

  it('jumlah transfer paling banyak n-1 dan melunasi semuanya', () => {
    const balances = { a: -70000, b: -30000, c: 50000, d: 40000, e: 10000 };
    const t = simplifyDebts(balances);
    expect(t.length).toBeLessThanOrEqual(4);
    const after: Record<string, number> = { ...balances };
    t.forEach((x) => {
      after[x.from] += x.amount;
      after[x.to] -= x.amount;
    });
    Object.values(after).forEach((v) => expect(v).toBe(0));
  });

  it('saldo tidak nol ditolak', () => {
    expect(() => simplifyDebts({ a: -100, b: 50 })).toThrow();
  });

  it('computeBalances: dibayar - porsi, lalu pelunasan', () => {
    // A bayar 90rb untuk A,B,C. B melunasi 30rb ke A.
    const exp = [{ paidBy: 'A', total: 90000, shares: { A: 30000, B: 30000, C: 30000 } }];
    expect(computeBalances(exp)).toEqual({ A: 60000, B: -30000, C: -30000 });
    expect(computeBalances(exp, [{ from: 'B', to: 'A', amount: 30000 }])).toEqual({ A: 30000, B: 0, C: -30000 });
  });
});
