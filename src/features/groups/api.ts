import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useEffect } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { supabase } from '@/lib/supabase';
import { fromDb } from '@/lib/money';
import type { ExpenseSplit, Group, GroupMember, SharedExpense, Settlement } from '@/types/database';
import { buildSharedExpenseArgs, groupErrorMessage, type SharedExpenseInput } from './logic';
import type { Shares } from './split';

export type SharedExpenseRecord = Omit<SharedExpense, 'total_amount' | 'tax' | 'service_charge' | 'discount'> & {
  total_amount: number;
  tax: number;
  service_charge: number;
  discount: number;
  splits: Array<Omit<ExpenseSplit, 'share_amount' | 'percent'> & { share_amount: number; percent: number | null }>;
};

// Semua query satu grup diawali ['group', groupId] agar bisa di-invalidate sekaligus (lihat useGroupRealtime).
const groupKey = (groupId: string, part: string) => ['group', groupId, part];

/**
 * Muat ulang daftar grup (jumlah anggota) dan saldo Anda, keduanya berawalan ['groups']; dengan `groupId`, juga semua
 * query grup itu.
 */
export function refreshGroup(qc: QueryClient, groupId?: string) {
  return Promise.all([
    groupId ? qc.invalidateQueries({ queryKey: ['group', groupId] }) : null,
    qc.invalidateQueries({ queryKey: ['groups'] }),
  ]);
}

/** UPDATE yang tidak mengenai baris: RLS menolak, atau data sudah berubah di perangkat lain. */
const NO_ROWS = 'Anda tidak punya izin atau data sudah berubah. Muat ulang lalu coba lagi.';

/** Lempar error dengan pesan yang bisa dibaca pengguna. */
function fail(error: unknown, fallback?: string): never {
  throw new Error(groupErrorMessage(error, fallback));
}

/** `memberCount`: anggota termasuk tamu. */
export type GroupRecord = Group & { memberCount: number };

export function useGroups() {
  return useQuery({
    queryKey: ['groups'],
    queryFn: async (): Promise<GroupRecord[]> => {
      const { data, error } = await supabase
        .from('groups')
        .select('*, group_members(count)')
        .order('created_at', { ascending: false });
      if (error) fail(error, 'Gagal memuat grup.');
      return (data as Array<Group & { group_members: Array<{ count: number }> }>).map(({ group_members, ...group }) => ({
        ...group,
        memberCount: group_members[0]?.count ?? 0,
      }));
    },
  });
}

/** Saldo bersih Anda per grup (groupId -> rupiah; positif = akan menerima). Dua query untuk semua grup. */
export function useMyGroupBalances() {
  const userId = useAuth().session?.user.id;
  return useQuery({
    enabled: !!userId,
    queryKey: ['groups', 'my-balances', userId],
    queryFn: async (): Promise<Record<string, number>> => {
      const mine = await supabase.from('group_members').select('id').eq('user_id', userId);
      if (mine.error) fail(mine.error, 'Gagal memuat saldo.');
      const ids = (mine.data as Array<{ id: string }>).map((m) => m.id);
      if (ids.length === 0) return {};
      const { data, error } = await supabase
        .from('group_member_balances')
        .select('group_id, net_balance')
        .in('member_id', ids);
      if (error) fail(error, 'Gagal memuat saldo.');
      return Object.fromEntries(
        (data as Array<{ group_id: string; net_balance: number | string }>).map((b) => [b.group_id, fromDb(b.net_balance)]),
      );
    },
  });
}

/** `name`: nama tamu atau nama akun dari rpc group_member_names (RLS profiles hanya profil sendiri). */
export type GroupMemberRecord = GroupMember & { name: string | null };

export function useGroupMembers(groupId: string | undefined) {
  return useQuery({
    enabled: !!groupId,
    queryKey: groupKey(groupId ?? '', 'members'),
    queryFn: async (): Promise<GroupMemberRecord[]> => {
      const [members, names] = await Promise.all([
        supabase.from('group_members').select('*').eq('group_id', groupId).order('joined_at'),
        supabase.rpc('group_member_names', { p_group_id: groupId }),
      ]);
      if (members.error) fail(members.error, 'Gagal memuat anggota.');
      if (names.error) fail(names.error, 'Gagal memuat nama anggota.');
      const nameById = new Map(
        (names.data as Array<{ member_id: string; display_name: string | null }>).map((n) => [n.member_id, n.display_name]),
      );
      return (members.data as GroupMember[]).map((m) => ({ ...m, name: nameById.get(m.id) ?? null }));
    },
  });
}

/** Buat grup; pemilik otomatis jadi anggota. Mengembalikan id grup. */
export function useCreateGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string): Promise<string> => {
      if (!name.trim()) throw new Error('Isi nama grup.');
      const { data, error } = await supabase.rpc('create_group', { p_name: name.trim() });
      if (error) fail(error, 'Gagal membuat grup.');
      return data as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['groups'] }),
  });
}

/** Gabung dengan kode undangan. Mengembalikan id grup. */
export function useJoinGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (code: string): Promise<string> => {
      if (!code.trim()) throw new Error('Isi kode undangan.');
      const { data, error } = await supabase.rpc('join_group', { p_code: code.trim() });
      if (error) fail(error, 'Gagal bergabung.');
      return data as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['groups'] }),
  });
}

export function useAddGuest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { groupId: string; name: string }) => {
      if (!input.name.trim()) throw new Error('Isi nama tamu.');
      if (input.name.trim().length > 40) throw new Error('Nama tamu paling banyak 40 huruf.');
      const { error } = await supabase.from('group_members').insert({ group_id: input.groupId, guest_name: input.name.trim() });
      if (error) fail(error, 'Gagal menambah tamu.');
    },
    onSuccess: (_d, input) => refreshGroup(qc, input.groupId),
  });
}

/** Pengeluaran bersama (belum dihapus) beserta porsi tiap anggota, terbaru dulu. */
export function useSharedExpenses(groupId: string) {
  return useQuery({
    queryKey: groupKey(groupId, 'expenses'),
    queryFn: async (): Promise<SharedExpenseRecord[]> => {
      const { data, error } = await supabase
        .from('shared_expenses')
        .select('*, splits:expense_splits(*)')
        .eq('group_id', groupId)
        .is('deleted_at', null)
        .order('occurred_at', { ascending: false });
      if (error) fail(error, 'Gagal memuat pengeluaran.');
      return (data as Array<SharedExpense & { splits: ExpenseSplit[] }>).map((e) => ({
        ...e,
        total_amount: fromDb(e.total_amount),
        tax: fromDb(e.tax),
        service_charge: fromDb(e.service_charge),
        discount: fromDb(e.discount),
        splits: e.splits.map((s) => ({
          ...s,
          share_amount: fromDb(s.share_amount),
          percent: s.percent === null ? null : Number(s.percent),
        })),
      }));
    },
  });
}

/** Hitung porsi dengan split.ts lalu simpan atomik lewat rpc. Mengembalikan id pengeluaran. */
export function useCreateSharedExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SharedExpenseInput): Promise<string> => {
      const args = buildSharedExpenseArgs(input);
      const { data, error } = await supabase.rpc('create_shared_expense', args);
      if (error) fail(error, 'Gagal menyimpan pengeluaran.');
      return data as string;
    },
    onSuccess: (_d, input) => refreshGroup(qc, input.groupId),
  });
}

/** Soft delete; saldo di view otomatis mengabaikan yang terhapus. */
export function useDeleteSharedExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { groupId: string; expenseId: string }) => {
      const { data, error } = await supabase
        .from('shared_expenses')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', input.expenseId)
        .select('id');
      if (error) fail(error, 'Gagal menghapus pengeluaran. Periksa koneksi lalu coba lagi.');
      if (!data?.length) throw new Error(NO_ROWS);
    },
    onSuccess: (_d, input) => refreshGroup(qc, input.groupId),
  });
}

/** Saldo bersih tiap anggota (memberId -> rupiah; positif = akan menerima). */
export function useGroupBalances(groupId: string | undefined) {
  return useQuery({
    enabled: !!groupId,
    queryKey: groupKey(groupId ?? '', 'balances'),
    queryFn: async (): Promise<Shares> => {
      const { data, error } = await supabase
        .from('group_member_balances')
        .select('member_id, net_balance')
        .eq('group_id', groupId);
      if (error) fail(error, 'Gagal memuat saldo.');
      const balances: Shares = {};
      for (const row of data as Array<{ member_id: string; net_balance: number | string }>) {
        balances[row.member_id] = fromDb(row.net_balance);
      }
      return balances;
    },
  });
}

export function useCreateSettlement() {
  const qc = useQueryClient();
  return useMutation({
    /**
     * rpc record_settlement (0006) menolak pelunasan yang melebihi utang tersisa (`already_settled`),
     * mis. saat dua perangkat menandai lunas bersamaan. `clientId` dibuat per konfirmasi: kirim ulang tidak menggandakan.
     */
    mutationFn: async (input: { groupId: string; fromMember: string; toMember: string; amount: number; clientId: string }) => {
      if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error('Jumlah pelunasan harus lebih dari 0.');
      const { error } = await supabase.rpc('record_settlement', {
        p_group_id: input.groupId,
        p_from: input.fromMember,
        p_to: input.toMember,
        p_amount: input.amount,
        p_client_id: input.clientId,
      });
      if (error) fail(error, 'Gagal mencatat pelunasan. Periksa koneksi lalu coba lagi.');
    },
    // Juga saat gagal: already_settled berarti saldo di layar sudah usang.
    onSettled: (_d, _e, input) => refreshGroup(qc, input.groupId),
  });
}

export type SettlementRecord = Omit<Settlement, 'amount'> & { amount: number };

/** Pelunasan yang belum dibatalkan, terbaru dulu. */
export function useSettlements(groupId: string) {
  return useQuery({
    queryKey: groupKey(groupId, 'settlements'),
    queryFn: async (): Promise<SettlementRecord[]> => {
      const { data, error } = await supabase
        .from('settlements')
        .select('*')
        .eq('group_id', groupId)
        .is('deleted_at', null)
        .order('settled_at', { ascending: false });
      if (error) fail(error, 'Gagal memuat pelunasan.');
      return (data as Settlement[]).map((s) => ({ ...s, amount: fromDb(s.amount) }));
    },
  });
}

/** Batalkan pelunasan (soft delete). RLS 0004: hanya pencatat, pihak yang terlibat, atau pembuat grup. */
export function useCancelSettlement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { groupId: string; settlementId: string }) => {
      const { data, error } = await supabase
        .from('settlements')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', input.settlementId)
        .select('id');
      if (error) fail(error, 'Gagal membatalkan pelunasan. Periksa koneksi lalu coba lagi.');
      if (!data?.length) throw new Error(NO_ROWS);
    },
    onSuccess: (_d, input) => refreshGroup(qc, input.groupId),
  });
}

/**
 * Tautkan tamu ke akun (rpc claim_guest, 0007): pengeluaran, porsi, dan pelunasan tamu pindah ke akun tujuan,
 * lalu baris tamu dihapus. Tidak bisa dibatalkan.
 */
export function useClaimGuest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { groupId: string; guestId: string; targetId: string }) => {
      const { error } = await supabase.rpc('claim_guest', {
        p_group_id: input.groupId,
        p_guest_member: input.guestId,
        p_target_member: input.targetId,
      });
      if (error) fail(error, 'Gagal menautkan tamu. Periksa koneksi lalu coba lagi.');
    },
    // Anggota, saldo, pengeluaran, dan pelunasan semuanya berubah; muat ulang juga bila gagal (data mungkin usang).
    onSettled: (_d, _e, input) => refreshGroup(qc, input.groupId),
  });
}

/**
 * Dengarkan perubahan grup secara realtime; setiap event memuat ulang semua query grup itu.
 * expense_splits tidak punya group_id, tetapi selalu dibuat bersama shared_expenses (fungsi SQL atomik).
 */
export function useGroupRealtime(groupId: string | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!groupId) return;
    const refresh = () => refreshGroup(qc, groupId);
    // Nama unik per mount: realtime-js mengembalikan channel lama bila namanya sama, dan .on() setelah
    // subscribe melempar error (mis. saat halaman grup dibuka lagi sebelum channel lama selesai dilepas).
    const channel = supabase.channel(`group:${groupId}:${Crypto.randomUUID()}`);
    for (const table of ['shared_expenses', 'settlements', 'group_members']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `group_id=eq.${groupId}` }, refresh);
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, qc]);
}
