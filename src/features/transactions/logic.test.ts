import { describe, expect, it } from 'vitest';
import { categoryIcon, filterTxns, groupByDay } from './logic';

const now = new Date(2026, 10, 25, 9, 0);
const at = (id: string, month: number, day: number, hour: number, minute = 0) => ({
  id,
  occurred_at: new Date(2026, month, day, hour, minute).toISOString(),
});

describe('groupByDay', () => {
  it('mengelompokkan per tanggal lokal dan menjaga urutan', () => {
    const groups = groupByDay(
      [at('a', 10, 25, 8), at('b', 10, 25, 0, 0), at('c', 10, 24, 23, 59), at('d', 10, 23, 12), at('e', 10, 23, 7)],
      now,
    );
    expect(groups.map((g) => [g.label, g.items.map((x) => x.id)])).toEqual([
      ['Hari ini', ['a', 'b']],
      ['Kemarin', ['c']],
      ['Senin, 23 November', ['d', 'e']],
    ]);
  });
  it('kosong bila tidak ada transaksi', () => {
    expect(groupByDay([], now)).toEqual([]);
  });
});

describe('filterTxns', () => {
  const txns = [{ type: 'income' as const }, { type: 'expense' as const }, { type: 'transfer' as const }];
  it('menyaring menurut jenis; transfer hanya di semua', () => {
    expect(filterTxns(txns, 'all')).toHaveLength(3);
    expect(filterTxns(txns, 'income')).toEqual([{ type: 'income' }]);
    expect(filterTxns(txns, 'expense')).toEqual([{ type: 'expense' }]);
  });
});

describe('categoryIcon', () => {
  it('memetakan nama kategori, cadangan tag', () => {
    expect(categoryIcon('Makan & Minum')).toBe('coffee');
    expect(categoryIcon('Gaji')).toBe('briefcase');
    expect(categoryIcon('Hewan peliharaan')).toBe('tag');
    expect(categoryIcon(null)).toBe('tag');
  });
});
