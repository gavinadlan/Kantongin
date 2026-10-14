import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { Body, Button, Columns, EmptyState, HeroCard, Money, ProgressBar, Row, Screen, Section } from '@/components/ui';
import { spacing, useBreakpoint, useTheme } from '@/constants/theme';
import { useBudgets } from '@/features/budgets/api';
import { BudgetBar, levelColor } from '@/features/budgets/BudgetBar';
import { buildBudgetRows, expenseByCategory, totalsOf } from '@/features/budgets/logic';
import { summarize, useCategories, useTransactions } from '@/features/transactions/api';
import { useCreateWallet, useWallets } from '@/features/wallets/api';
import { periodFor, periodLabel } from '@/lib/date';
import { formatRupiah } from '@/lib/money';

export default function Dashboard() {
  const t = useTheme();
  const bp = useBreakpoint();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const period = useMemo(() => periodFor(new Date()), []);
  const wallets = useWallets();
  const txns = useTransactions(period.start, period.end);
  const categories = useCategories();
  const budgets = useBudgets(period.monthKey);
  const createWallet = useCreateWallet();

  const total = (wallets.data ?? []).reduce((a, w) => a + w.balance, 0);
  const sum = summarize(txns.data ?? []);
  const catName = (id: string) => categories.data?.find((c) => c.id === id)?.name ?? 'Tanpa kategori';
  const topCats = Object.entries(sum.byCategory)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const budgetRows = buildBudgetRows(
    (categories.data ?? []).filter((c) => c.type === 'expense'),
    budgets.data ?? [],
    expenseByCategory(txns.data ?? []),
  );
  const budgetTotals = totalsOf(budgetRows);
  const refreshing = wallets.isRefetching || txns.isRefetching || budgets.isRefetching;

  const refresh = () => {
    wallets.refetch();
    txns.refetch();
    budgets.refetch();
  };

  const hasBudget = budgetRows.length > 0;
  const over = budgetTotals.remaining < 0;

  const hero = (
    <HeroCard coin={!hasBudget} style={{ gap: spacing.md }}>
      {hasBudget ? (
        <>
          <Body muted>{over ? `Budget ${periodLabel(period)} terlampaui` : `Sisa budget ${periodLabel(period)}`}</Body>
          <Money value={Math.abs(budgetTotals.remaining)} size={44} color={over ? t.expense : undefined} />
          <ProgressBar
            ratio={budgetTotals.ratio}
            color={budgetTotals.level === 'ok' ? t.accent : levelColor(budgetTotals.level, t)}
            height={10}
            animate
            coin
          />
          <View>
            <Body muted>Terpakai {formatRupiah(budgetTotals.spent)}</Body>
            <Body muted>dari {formatRupiah(budgetTotals.budget)}</Body>
          </View>
        </>
      ) : (
        <>
          <Body muted>Total saldo</Body>
          <Money value={total} size={44} />
          <Body muted>Atur budget untuk melihat sisa uang bulan ini.</Body>
        </>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm }}>
        <View style={{ flexGrow: 1, minWidth: 150 }}>
          <Button title="Catat transaksi" onPress={() => router.push('/transaction/new')} />
        </View>
        <Button variant="text" title="Atur budget" onPress={() => router.push('/budget')} />
      </View>
    </HeroCard>
  );

  const details = (
    <>
      <Section title="Dompet">
        {(wallets.data ?? []).map((w) => (
          <Row key={w.id} label={w.name} value={formatRupiah(w.balance)} />
        ))}
        {hasBudget && (wallets.data ?? []).length > 1 && <Row label="Total" value={formatRupiah(total)} />}
      </Section>

      <Section title={periodLabel(period)}>
        <Row label="Pemasukan" value={formatRupiah(sum.income)} valueColor={t.income} />
        <Row label="Pengeluaran" value={formatRupiah(sum.expense)} valueColor={t.expense} />
      </Section>

      <Section title="Pengeluaran terbesar">
        {topCats.length === 0 ? (
          <Body muted>Belum ada pengeluaran bulan ini. Catat yang pertama dari tombol di atas.</Body>
        ) : (
          topCats.map(([id, amount]) => <Row key={id} label={catName(id)} value={formatRupiah(amount)} />)
        )}
      </Section>

      {hasBudget && (
        <Section title="Budget per kategori">
          <View style={{ gap: spacing.lg }}>
            {budgetRows.slice(0, 3).map((row) => (
              <BudgetBar key={row.categoryId} {...row} />
            ))}
          </View>
        </Section>
      )}
    </>
  );

  return (
    <Screen wide>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: bp === 'compact' ? spacing.lg : spacing.xl,
          paddingTop: insets.top + (bp === 'expanded' ? spacing.xxxl : spacing.md),
          paddingBottom: spacing.xxxl,
          gap: spacing.xl,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      >
        {/* Di layar lebar logo ada di sidebar; di layar kecil logo kecil di kolom isi, sejajar tepi kiri teks. */}
        {bp !== 'expanded' && (
          <View style={{ paddingLeft: spacing.inset }}>
            <BrandMark size={112} flushStart />
          </View>
        )}
        {wallets.isSuccess && wallets.data.length === 0 ? (
          <HeroCard coin>
            <EmptyState
              title="Mulai dengan satu dompet."
              hint="Dompet menyimpan saldo, misalnya tunai, rekening bank, atau e-wallet."
              action={<Button title="Buat dompet Tunai" onPress={() => createWallet.mutate({ name: 'Tunai', type: 'cash' })} loading={createWallet.isPending} />}
            />
          </HeroCard>
        ) : (
          <Columns left={hero} right={details} />
        )}
      </ScrollView>
    </Screen>
  );
}
