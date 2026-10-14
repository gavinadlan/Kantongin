import { describe, expect, it } from 'vitest';
import { budgetLevel, buildBudgetRows, expenseByCategory, previewSpend, statusText, totalsOf } from './logic';

describe('budgetLevel', () => {
  it('batas 80% dan 100%', () => {
    expect(budgetLevel(0, 100)).toBe('ok');
    expect(budgetLevel(79, 100)).toBe('ok');
    expect(budgetLevel(80, 100)).toBe('warning');
    expect(budgetLevel(99, 100)).toBe('warning');
    expect(budgetLevel(100, 100)).toBe('over');
    expect(budgetLevel(150, 100)).toBe('over');
  });

  it('tidak terkena kesalahan pecahan pada angka besar', () => {
    // 80% dari 1.500.000 = 1.200.000 tepat
    expect(budgetLevel(1_199_999, 1_500_000)).toBe('ok');
    expect(budgetLevel(1_200_000, 1_500_000)).toBe('warning');
  });

  it('budget nol', () => {
    expect(budgetLevel(0, 0)).toBe('ok');
    expect(budgetLevel(5000, 0)).toBe('over');
  });
});

describe('expenseByCategory', () => {
  it('hanya menghitung pengeluaran yang punya kategori', () => {
    const r = expenseByCategory([
      { type: 'expense', amount: 10000, category_id: 'a' },
      { type: 'expense', amount: 5000, category_id: 'a' },
      { type: 'expense', amount: 7000, category_id: 'b' },
      { type: 'income', amount: 99999, category_id: 'a' },
      { type: 'transfer', amount: 12345, category_id: 'a' },
      { type: 'expense', amount: 3000, category_id: null },
    ]);
    expect(r).toEqual({ a: 15000, b: 7000 });
  });
});

describe('buildBudgetRows & totalsOf', () => {
  const cats = [
    { id: 'a', name: 'Makan' },
    { id: 'b', name: 'Transport' },
    { id: 'c', name: 'Hiburan' },
  ];
  const budgets = [
    { id: '1', category_id: 'a', amount: 100000 },
    { id: '2', category_id: 'b', amount: 50000 },
    { id: '3', category_id: 'c', amount: 200000 },
  ];

  it('mengurutkan dari yang paling dekat batas', () => {
    const rows = buildBudgetRows(cats, budgets, { a: 90000, b: 60000, c: 20000 });
    expect(rows.map((r) => r.name)).toEqual(['Transport', 'Makan', 'Hiburan']);
    expect(rows[0]).toMatchObject({ spent: 60000, remaining: -10000, level: 'over' });
    expect(rows[1]).toMatchObject({ level: 'warning', remaining: 10000 });
    expect(rows[2]).toMatchObject({ level: 'ok' });
  });

  it('kategori tanpa pengeluaran terhitung nol', () => {
    const rows = buildBudgetRows(cats, budgets, {});
    expect(rows.every((r) => r.spent === 0 && r.level === 'ok')).toBe(true);
  });

  it('total', () => {
    const rows = buildBudgetRows(cats, budgets, { a: 90000, b: 60000, c: 20000 });
    expect(totalsOf(rows)).toMatchObject({ budget: 350000, spent: 170000, remaining: 180000, level: 'ok' });
  });

  it('total tanpa budget', () => {
    expect(totalsOf([])).toMatchObject({ budget: 0, spent: 0, remaining: 0, level: 'ok', ratio: 0 });
  });
});

describe('statusText & previewSpend', () => {
  it('teks status', () => {
    expect(statusText({ budget: 100000, spent: 20000, remaining: 80000, level: 'ok' })).toBe('Sisa Rp80.000');
    expect(statusText({ budget: 100000, spent: 90000, remaining: 10000, level: 'warning' })).toBe('Hampir habis, sisa Rp10.000');
    expect(statusText({ budget: 100000, spent: 100000, remaining: 0, level: 'over' })).toBe('Budget habis');
    expect(statusText({ budget: 100000, spent: 130000, remaining: -30000, level: 'over' })).toBe('Melebihi Rp30.000');
  });

  it('pratinjau menambah pengeluaran', () => {
    expect(previewSpend(10000, 100000, 20000)).toMatchObject({ afterSpent: 30000, level: 'ok', message: 'Sisa budget kategori ini setelah ini: Rp70.000.' });
    expect(previewSpend(60000, 100000, 25000)).toMatchObject({ level: 'warning', message: 'Budget kategori ini akan terpakai 85%, sisa Rp15.000.' });
    expect(previewSpend(60000, 100000, 40000)).toMatchObject({ level: 'over', message: 'Budget kategori ini akan habis (Rp100.000).' });
    expect(previewSpend(60000, 100000, 70000)).toMatchObject({ level: 'over', message: 'Melebihi budget Rp100.000 sebesar Rp30.000.' });
  });
});
