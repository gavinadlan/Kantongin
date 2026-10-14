import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { supabase } from '@/lib/supabase';
import { fromDb } from '@/lib/money';
import type { Category, NewTransaction, Transaction } from '@/types/database';

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<Category[]> => {
      const { data, error } = await supabase.from('categories').select('*').is('deleted_at', null).order('name');
      if (error) throw error;
      return data as Category[];
    },
  });
}

/** Transaksi dalam rentang [start, end) */
export function useTransactions(start: Date, end: Date) {
  return useQuery({
    queryKey: ['transactions', start.toISOString(), end.toISOString()],
    queryFn: async (): Promise<Array<Omit<Transaction, 'amount'> & { amount: number }>> => {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .is('deleted_at', null)
        .gte('occurred_at', start.toISOString())
        .lt('occurred_at', end.toISOString())
        .order('occurred_at', { ascending: false });
      if (error) throw error;
      return (data as Transaction[]).map((t) => ({ ...t, amount: fromDb(t.amount) }));
    },
  });
}

export function useAddTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewTransaction) => {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
      if (!userId) throw new Error('Belum masuk');
      if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error('Jumlah harus lebih dari 0');
      const { error } = await supabase.from('transactions').insert({
        ...input,
        user_id: userId,
        // client_id mencegah duplikat bila permintaan terkirim dua kali / saat sinkron offline nanti
        client_id: Crypto.randomUUID(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['wallets'] });
    },
  });
}

export function useDeleteTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('transactions').update({ deleted_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['wallets'] });
    },
  });
}

/** Ringkasan: total masuk/keluar dan pengeluaran per kategori (dihitung di klien dari transaksi periode) */
export function summarize(txns: Array<{ type: string; amount: number; category_id: string | null }>) {
  let income = 0;
  let expense = 0;
  const byCategory: Record<string, number> = {};
  for (const t of txns) {
    if (t.type === 'income') income += t.amount;
    else if (t.type === 'expense') {
      expense += t.amount;
      const key = t.category_id ?? 'none';
      byCategory[key] = (byCategory[key] ?? 0) + t.amount;
    }
  }
  return { income, expense, byCategory };
}
