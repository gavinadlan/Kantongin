import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { fromDb } from '@/lib/money';
import type { WalletBalance, WalletType } from '@/types/database';

export interface WalletWithBalance {
  id: string;
  name: string;
  balance: number;
}

export function useWallets() {
  return useQuery({
    queryKey: ['wallets'],
    queryFn: async (): Promise<WalletWithBalance[]> => {
      const { data, error } = await supabase.from('wallet_balances').select('*').order('name');
      if (error) throw error;
      return (data as WalletBalance[]).map((w) => ({ id: w.wallet_id, name: w.name, balance: fromDb(w.balance) }));
    },
  });
}

export function useCreateWallet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; type?: WalletType; initialBalance?: number }) => {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
      if (!userId) throw new Error('Belum masuk');
      const { error } = await supabase.from('wallets').insert({
        user_id: userId,
        name: input.name,
        type: input.type ?? 'cash',
        initial_balance: input.initialBalance ?? 0,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['wallets'] }),
  });
}
