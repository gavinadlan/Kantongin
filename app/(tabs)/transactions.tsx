import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Body, Button, ConfirmButtons, EmptyState, Screen, Tappable } from '@/components/ui';
import { spacing, useTheme } from '@/constants/theme';
import { useCategories, useDeleteTransaction, useTransactions } from '@/features/transactions/api';
import { formatDateShort, periodFor } from '@/lib/date';
import { formatRupiah } from '@/lib/money';

export default function Transactions() {
  const t = useTheme();
  const router = useRouter();
  const period = useMemo(() => periodFor(new Date()), []);
  const txns = useTransactions(period.start, period.end);
  const categories = useCategories();
  const del = useDeleteTransaction();
  // Konfirmasi hapus di dalam halaman: Alert.alert tidak tampil di web.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const catName = (id: string | null) => (id ? categories.data?.find((c) => c.id === id)?.name : null) ?? 'Tanpa kategori';

  function toggle(id: string) {
    setConfirming(confirming === id ? null : id);
    setError(null);
  }

  async function remove(id: string) {
    setError(null);
    try {
      await del.mutateAsync(id);
      setConfirming(null);
    } catch {
      setError('Gagal menghapus. Periksa koneksi lalu coba lagi.');
    }
  }

  return (
    <Screen>
      <FlatList
        data={txns.data ?? []}
        extraData={[confirming, error, del.isPending]}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, flexGrow: 1 }}
        refreshing={txns.isRefetching}
        onRefresh={() => txns.refetch()}
        ListEmptyComponent={
          txns.isLoading ? null : (
            <EmptyState
              title="Belum ada transaksi"
              hint="Catat pengeluaran pertama Anda."
              action={<Button title="+ Catat transaksi" onPress={() => router.push('/transaction/new')} />}
            />
          )
        }
        renderItem={({ item }) => {
          const sign = item.type === 'income' ? '+' : item.type === 'expense' ? '-' : '';
          const color = item.type === 'income' ? t.income : item.type === 'expense' ? t.expense : t.text;
          const title = item.merchant || item.note || catName(item.category_id);
          return (
            <View style={{ backgroundColor: t.card, borderRadius: 12, padding: spacing.md, gap: spacing.sm }}>
              <Tappable
                accessibilityLabel={`${title}, ${sign}${formatRupiah(item.amount)}`}
                accessibilityHint="Ketuk untuk menghapus"
                onPress={() => toggle(item.id)}
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <View style={{ flex: 1, paddingRight: spacing.md }}>
                  <Body style={{ fontWeight: '600' }}>{title}</Body>
                  <Body muted style={{ fontSize: 13 }}>
                    {catName(item.category_id)} · {formatDateShort(item.occurred_at)}
                  </Body>
                </View>
                <Body style={{ color, fontWeight: '700' }}>
                  {sign}
                  {formatRupiah(item.amount)}
                </Body>
              </Tappable>
              {confirming === item.id && (
                <>
                  <Body>Hapus transaksi ini?</Body>
                  {error && <Body style={{ color: t.expense }}>{error}</Body>}
                  <ConfirmButtons
                    title="Ya, hapus"
                    onConfirm={() => remove(item.id)}
                    onCancel={() => setConfirming(null)}
                    loading={del.isPending}
                  />
                </>
              )}
            </View>
          );
        }}
      />
      <View style={{ position: 'absolute', right: spacing.lg, bottom: spacing.lg }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tambah transaksi"
          onPress={() => router.push('/transaction/new')}
          style={{ backgroundColor: t.primary, width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' }}
        >
          <Feather name="plus" size={26} color={t.primaryText} />
        </Pressable>
      </View>
    </Screen>
  );
}
