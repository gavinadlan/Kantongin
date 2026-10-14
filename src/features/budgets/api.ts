import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { fromDb } from '@/lib/money';
import type { Budget } from '@/types/database';

export type BudgetRecord = Omit<Budget, 'amount'> & { amount: number };

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Belum masuk');
  return id;
}

/** Budget untuk satu bulan; monthKey berbentuk "YYYY-MM-01". */
export function useBudgets(monthKey: string) {
  return useQuery({
    queryKey: ['budgets', monthKey],
    queryFn: async (): Promise<BudgetRecord[]> => {
      const { data, error } = await supabase.from('budgets').select('*').eq('month', monthKey);
      if (error) throw error;
      return (data as Budget[]).map((b) => ({ ...b, amount: fromDb(b.amount) }));
    },
  });
}

/** Simpan (buat atau ubah) budget satu kategori untuk satu bulan. */
export function useSaveBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { categoryId: string; monthKey: string; amount: number }) => {
      if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error('Budget harus lebih dari 0');
      const userId = await requireUserId();
      const { error } = await supabase
        .from('budgets')
        .upsert(
          { user_id: userId, category_id: input.categoryId, month: input.monthKey, amount: input.amount },
          { onConflict: 'user_id,category_id,month' },
        );
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['budgets'] }),
  });
}

export function useDeleteBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (budgetId: string) => {
      const { error } = await supabase.from('budgets').delete().eq('id', budgetId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['budgets'] }),
  });
}

/** Salin semua budget dari bulan lain (mis. bulan lalu) ke bulan ini. Yang sudah ada ditimpa. */
export function useCopyBudgets() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { fromMonthKey: string; toMonthKey: string }) => {
      const userId = await requireUserId();
      const { data, error } = await supabase.from('budgets').select('category_id, amount').eq('month', input.fromMonthKey);
      if (error) throw error;
      const rows = (data ?? []).map((b) => ({
        user_id: userId,
        category_id: b.category_id as string,
        month: input.toMonthKey,
        amount: fromDb(b.amount as number | string),
      }));
      if (rows.length === 0) return 0;
      const { error: upErr } = await supabase.from('budgets').upsert(rows, { onConflict: 'user_id,category_id,month' });
      if (upErr) throw upErr;
      return rows.length;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['budgets'] }),
  });
}
