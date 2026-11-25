import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { AddTransactionButton } from '@/components/AddTransactionButton';
import {
  Body,
  Button,
  Card,
  Chip,
  ConfirmButtons,
  H1,
  Heading,
  IconBadge,
  Money,
  Placeholder,
  Screen,
  Tappable,
  Tile,
} from '@/components/ui';
import { spacing, useBreakpoint, useTheme } from '@/constants/theme';
import { summarize, useCategories, useDeleteTransaction, useTransactions } from '@/features/transactions/api';
import { categoryIcon, filterTxns, groupByDay, type TxnFilter } from '@/features/transactions/logic';
import { useWallets } from '@/features/wallets/api';
import { periodFor, periodLabel } from '@/lib/date';
import { formatRupiah } from '@/lib/money';

const FILTERS: Array<[TxnFilter, string]> = [
  ['all', 'Semua'],
  ['expense', 'Pengeluaran'],
  ['income', 'Pemasukan'],
];
const EMPTY_TITLE: Record<TxnFilter, string> = {
  all: 'Belum ada transaksi',
  expense: 'Belum ada pengeluaran',
  income: 'Belum ada pemasukan',
};

export default function Transactions() {
  const t = useTheme();
  const expanded = useBreakpoint() === 'expanded';
  const router = useRouter();
  const period = useMemo(() => periodFor(new Date()), []);
  const txns = useTransactions(period.start, period.end);
  const categories = useCategories();
  const wallets = useWallets();
  const del = useDeleteTransaction();
  const [filter, setFilter] = useState<TxnFilter>('all');
  // Konfirmasi hapus di dalam halaman: Alert.alert tidak tampil di web.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const catName = (id: string | null) => (id ? categories.data?.find((c) => c.id === id)?.name : null) ?? 'Tanpa kategori';
  const walletName = (id: string) => wallets.data?.find((w) => w.id === id)?.name;

  const all = txns.data ?? [];
  const sum = summarize(all);
  const days = groupByDay(filterTxns(all, filter), new Date());
  const add = () => router.push('/transaction/new');

  function toggle(id: string) {
    setConfirming(confirming === id ? null : id);
    setError(null);
  }

  function pickFilter(next: TxnFilter) {
    setFilter(next);
    setConfirming(null);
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

  const summaryTile = (title: string, value: number, color: string) => (
    <Tile
      style={{ flex: 1, minHeight: 0, gap: spacing.xs }}
      color={color}
      title={title}
      value={txns.data ? <Money value={value} size={22} color={t.onTile} fit /> : '–'}
      hint={periodLabel(period)}
    />
  );

  const header = (
    <View style={{ gap: spacing.lg }}>
      {expanded && <H1>Transaksi</H1>}
      <View style={{ flexDirection: 'row', gap: spacing.lg }}>
        {summaryTile('Pemasukan', sum.income, t.mint)}
        {summaryTile('Pengeluaran', sum.expense, t.yellow)}
      </View>
      {all.length > 0 && (
        // Chip membawa marginBottom sendiri; ditarik agar jarak ke daftar sama dengan jarak lain.
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: -spacing.sm }}>
          {FILTERS.map(([key, label]) => (
            <Chip key={key} label={label} selected={filter === key} onPress={() => pickFilter(key)} />
          ))}
        </View>
      )}
    </View>
  );

  const empty = txns.isLoading ? (
    <Card>
      <Placeholder />
    </Card>
  ) : txns.isError ? (
    <Card style={{ gap: spacing.md }}>
      <Body>Transaksi gagal dimuat. Periksa koneksi lalu coba lagi.</Body>
      <Button variant="ghost" title="Muat ulang" onPress={() => txns.refetch()} loading={txns.isFetching} />
    </Card>
  ) : (
    <Card color={t.mint} style={{ gap: spacing.md }}>
      <Heading style={{ color: t.onTile }}>{EMPTY_TITLE[filter]}</Heading>
      <Body style={{ color: t.onTileMuted }}>Bulan ini masih kosong. Catat uang masuk dan keluar agar sisa uang Anda jelas.</Body>
      <Button title="Catat transaksi" onPress={add} />
    </Card>
  );

  const row = (item: (typeof all)[number], first: boolean) => {
    const income = item.type === 'income';
    const transfer = item.type === 'transfer';
    const sign = income ? '+' : transfer ? '' : '-';
    const title = transfer ? 'Transfer' : catName(item.category_id);
    const detail = [item.merchant, item.note, walletName(item.wallet_id)].filter(Boolean).join(' · ');
    return (
      <View key={item.id} style={{ borderTopWidth: first ? 0 : 1, borderColor: t.border, paddingVertical: spacing.sm, gap: spacing.md }}>
        <Tappable
          accessibilityLabel={`${title}, ${detail ? `${detail}, ` : ''}${sign}${formatRupiah(item.amount)}`}
          accessibilityHint="Ketuk untuk menghapus"
          accessibilityState={{ expanded: confirming === item.id }}
          onPress={() => toggle(item.id)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 }}
        >
          <IconBadge
            name={transfer ? 'repeat' : categoryIcon(title)}
            size={40}
            color={income ? t.mint : transfer ? t.sky : t.peach}
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Body style={{ fontWeight: '600' }}>{title}</Body>
            {detail ? (
              <Body muted style={{ fontSize: 13 }}>
                {detail}
              </Body>
            ) : null}
          </View>
          <Body style={{ color: income ? t.income : t.text, fontWeight: '700' }}>
            {sign}
            {formatRupiah(item.amount)}
          </Body>
        </Tappable>
        {confirming === item.id && (
          <View style={{ gap: spacing.sm, paddingBottom: spacing.sm }}>
            <Body>Hapus transaksi ini?</Body>
            {error && <Body style={{ color: t.expense }}>{error}</Body>}
            <ConfirmButtons
              title="Ya, hapus"
              onConfirm={() => remove(item.id)}
              onCancel={() => setConfirming(null)}
              loading={del.isPending}
            />
          </View>
        )}
      </View>
    );
  };

  return (
    <Screen>
      <FlatList
        data={days}
        extraData={[confirming, error, del.isPending, categories.data, wallets.data, t]}
        keyExtractor={(day) => day.key}
        contentContainerStyle={{
          padding: expanded ? spacing.xl : spacing.lg,
          paddingTop: expanded ? spacing.xxxl : spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.xl,
          flexGrow: 1,
        }}
        refreshing={txns.isRefetching}
        onRefresh={() => txns.refetch()}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        renderItem={({ item: day }) => (
          <View style={{ gap: spacing.sm }}>
            <Heading style={{ fontSize: 16, lineHeight: 22, letterSpacing: 0 }}>{day.label}</Heading>
            <Card style={{ paddingVertical: spacing.sm }}>{day.items.map((item, i) => row(item, i === 0))}</Card>
          </View>
        )}
      />
      {/* Layar lebar: melayang di luar kolom. Lainnya: di header (_layout), agar tidak menutupi jumlah uang. */}
      {expanded && <AddTransactionButton size={56} style={{ position: 'absolute', right: -64, bottom: spacing.lg }} />}
    </Screen>
  );
}
