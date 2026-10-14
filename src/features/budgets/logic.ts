/**
 * Logika budget. Murni (tanpa I/O) agar mudah diuji.
 * Semua jumlah adalah bilangan bulat rupiah.
 *
 * Tingkat:
 *  - ok       : terpakai di bawah 80% budget
 *  - warning  : terpakai 80% sampai di bawah 100%
 *  - over     : terpakai 100% atau lebih (budget habis / terlampaui)
 */
import { formatRupiah } from '@/lib/money';

export type BudgetLevel = 'ok' | 'warning' | 'over';

export interface BudgetRow {
  budgetId: string;
  categoryId: string;
  name: string;
  budget: number;
  spent: number;
  remaining: number; // bisa negatif bila terlampaui
  ratio: number; // spent / budget (tanpa batas atas); budget 0 dengan pengeluaran = Infinity
  level: BudgetLevel;
}

export interface BudgetTotals {
  budget: number;
  spent: number;
  remaining: number;
  ratio: number;
  level: BudgetLevel;
}

/** Perbandingan memakai bilangan bulat agar tidak terkena kesalahan pecahan. */
export function budgetLevel(spent: number, budget: number): BudgetLevel {
  if (spent >= budget) return budget === 0 && spent === 0 ? 'ok' : 'over';
  if (spent * 5 >= budget * 4) return 'warning'; // spent / budget >= 0.8
  return 'ok';
}

function ratioOf(spent: number, budget: number): number {
  if (budget > 0) return spent / budget;
  return spent > 0 ? Infinity : 0;
}

/** Total pengeluaran per kategori (hanya jenis expense dan yang punya kategori). */
export function expenseByCategory(
  txns: Array<{ type: string; amount: number; category_id: string | null }>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of txns) {
    if (t.type !== 'expense' || !t.category_id) continue;
    out[t.category_id] = (out[t.category_id] ?? 0) + t.amount;
  }
  return out;
}

/** Baris budget, diurutkan dari yang paling mendekati/melewati batas. */
export function buildBudgetRows(
  categories: Array<{ id: string; name: string }>,
  budgets: Array<{ id: string; category_id: string; amount: number }>,
  spentByCategory: Record<string, number>,
): BudgetRow[] {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const rows = budgets.map((b): BudgetRow => {
    const spent = spentByCategory[b.category_id] ?? 0;
    return {
      budgetId: b.id,
      categoryId: b.category_id,
      name: names.get(b.category_id) ?? 'Kategori',
      budget: b.amount,
      spent,
      remaining: b.amount - spent,
      ratio: ratioOf(spent, b.amount),
      level: budgetLevel(spent, b.amount),
    };
  });
  return rows.sort((a, b) => {
    if (a.ratio === b.ratio) return a.name.localeCompare(b.name);
    return b.ratio > a.ratio ? 1 : -1;
  });
}

export function totalsOf(rows: BudgetRow[]): BudgetTotals {
  const budget = rows.reduce((a, r) => a + r.budget, 0);
  const spent = rows.reduce((a, r) => a + r.spent, 0);
  return { budget, spent, remaining: budget - spent, ratio: ratioOf(spent, budget), level: budgetLevel(spent, budget) };
}

/** Kalimat status singkat untuk satu baris. */
export function statusText(row: { budget: number; spent: number; remaining: number; level: BudgetLevel }): string {
  if (row.level === 'over') {
    return row.spent === row.budget
      ? 'Budget habis'
      : `Melebihi ${formatRupiah(row.spent - row.budget)}`;
  }
  if (row.level === 'warning') return `Hampir habis, sisa ${formatRupiah(row.remaining)}`;
  return `Sisa ${formatRupiah(row.remaining)}`;
}

export interface SpendPreview {
  afterSpent: number;
  level: BudgetLevel;
  message: string;
}

/** Dampak mencatat pengeluaran `add` pada kategori yang punya budget. */
export function previewSpend(spent: number, budget: number, add: number): SpendPreview {
  const afterSpent = spent + add;
  const level = budgetLevel(afterSpent, budget);
  const remaining = budget - afterSpent;
  let message: string;
  if (level === 'over') {
    message =
      afterSpent === budget
        ? `Budget kategori ini akan habis (${formatRupiah(budget)}).`
        : `Melebihi budget ${formatRupiah(budget)} sebesar ${formatRupiah(afterSpent - budget)}.`;
  } else if (level === 'warning') {
    const pct = Math.round((afterSpent * 100) / budget);
    message = `Budget kategori ini akan terpakai ${pct}%, sisa ${formatRupiah(remaining)}.`;
  } else {
    message = `Sisa budget kategori ini setelah ini: ${formatRupiah(remaining)}.`;
  }
  return { afterSpent, level, message };
}
