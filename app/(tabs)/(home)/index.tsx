import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { Body, Button, Card, Columns, EmptyState, HeroCard, Heading, Money, Pill, ProgressBar, Row, Screen, Section, Tappable, Tile } from '@/components/ui';
import { font, radius, spacing, strokeWidth, useBreakpoint, useTheme } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthProvider';
import { useBudgets } from '@/features/budgets/api';
import { BudgetBar, levelColor } from '@/features/budgets/BudgetBar';
import { buildBudgetRows, expenseByCategory, totalsOf } from '@/features/budgets/logic';
import { useOpenReceipts } from '@/features/receipts/api';
import { receiptStatusLabel } from '@/features/receipts/logic';
import { summarize, useCategories, useTransactions } from '@/features/transactions/api';
import { useCreateWallet, useWallets } from '@/features/wallets/api';
import { firstName, formatDateLong, formatDateShort, greetingFor, periodFor, periodLabel } from '@/lib/date';
import { formatRupiah } from '@/lib/money';

export default function Dashboard() {
  const t = useTheme();
  const bp = useBreakpoint();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const now = useMemo(() => new Date(), []);
  const period = useMemo(() => periodFor(now), [now]);
  const { session } = useAuth();
  const name = firstName(session?.user.user_metadata?.full_name);
  const wallets = useWallets();
  const txns = useTransactions(period.start, period.end);
  const categories = useCategories();
  const budgets = useBudgets(period.monthKey);
  const createWallet = useCreateWallet();
  const openReceipts = useOpenReceipts();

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
  const refreshing = wallets.isRefetching || txns.isRefetching || budgets.isRefetching || openReceipts.isRefetching;

  const refresh = () => {
    wallets.refetch();
    txns.refetch();
    budgets.refetch();
    openReceipts.refetch();
  };

  const hasBudget = budgetRows.length > 0;
  const over = budgetTotals.remaining < 0;

  const hero = (
    <HeroCard style={{ gap: spacing.md }}>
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
        <Button variant="text" title="Scan struk" onPress={() => router.push('/scan/camera')} />
        <Button variant="text" title="Atur budget" onPress={() => router.push('/budget')} />
      </View>
    </HeroCard>
  );

  const budgetPill = !hasBudget ? (
    <Pill label="Atur budget" dot={t.yellow} onPress={() => router.push('/budget')} />
  ) : budgetTotals.level === 'over' ? (
    <Pill label="Budget terlampaui" dot={t.expense} color={t.peach} onPress={() => router.push('/budget')} />
  ) : budgetTotals.level === 'warning' ? (
    <Pill label="Budget hampir habis" dot={t.warn} color={t.peach} onPress={() => router.push('/budget')} />
  ) : (
    <Pill label="Budget aman" dot={t.aqua} />
  );

  // Kartu sapaan: tanggal, "Selamat siang, <nama>", logo, dan pil status bulan ini.
  const greeting = (
    <Card color={t.heroBg} style={{ padding: spacing.inset, gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={[{ color: t.onHeroMuted, fontSize: 14, lineHeight: 20 }, font('medium')]}>{formatDateLong(now)}</Text>
          <Text accessibilityRole="header" style={[{ color: t.onHero, fontSize: 26, lineHeight: 32, letterSpacing: -0.4 }, font('displayBold')]}>
            {greetingFor(now)}
            {name ? `, ${name}` : ''}
          </Text>
        </View>
        <View
          style={{
            backgroundColor: t.badge,
            borderRadius: radius.lg,
            borderWidth: strokeWidth,
            borderColor: t.onTile,
          }}
        >
          <BrandMark variant="symbol" size={44} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Pill label={`${(txns.data ?? []).length} transaksi bulan ini`} dot={t.aqua} onPress={() => router.push('/transactions')} />
        {budgetPill}
      </View>
    </Card>
  );

  const tiles = (
    <View style={{ gap: spacing.md }}>
      <Heading>{periodLabel(period)}</Heading>
      <View style={{ flexDirection: 'row', gap: spacing.lg }}>
        <Tile
          style={{ flex: 1 }}
          color={t.mint}
          icon="arrow-down-left"
          title="Pemasukan"
          value={<Money value={sum.income} size={22} color={t.onTile} fit />}
          hint="masuk bulan ini"
        />
        <Tile
          style={{ flex: 1 }}
          color={t.yellow}
          icon="arrow-up-right"
          title="Pengeluaran"
          value={<Money value={sum.expense} size={22} color={t.onTile} fit />}
          hint="keluar bulan ini"
        />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.lg }}>
        {hasBudget ? (
          <Tile
            style={{ flex: 1 }}
            color={t.sky}
            icon="credit-card"
            title="Total saldo"
            value={<Money value={total} size={22} color={t.onTile} fit />}
            hint={`${(wallets.data ?? []).length} dompet`}
          />
        ) : (
          <Tile
            style={{ flex: 1 }}
            color={t.sky}
            icon="pie-chart"
            title="Budget"
            value="Belum diatur"
            hint="Ketuk untuk mengatur"
            onPress={() => router.push('/budget')}
          />
        )}
        <Tile
          style={{ flex: 1 }}
          color={t.aqua}
          icon="list"
          title="Transaksi"
          value={String((txns.data ?? []).length)}
          hint="Lihat semua"
          onPress={() => router.push('/transactions')}
        />
      </View>
    </View>
  );

  const details = (
    <>
      {tiles}

      {/* Struk yang gagal dibaca atau ditinggalkan: buka lagi untuk disimpan, atau hapus dari layar periksa. */}
      {!!openReceipts.data?.length && (
        <Section title="Struk belum disimpan">
          {openReceipts.data.map((r) => {
            const label = r.merchant || 'Struk tanpa nama toko';
            const hint = `${receiptStatusLabel(r.status)} · ${formatDateShort(r.createdAt)}`;
            return (
              <Tappable
                key={r.id}
                accessibilityLabel={`${label}, ${hint}${r.total > 0 ? `, ${formatRupiah(r.total)}` : ''}`}
                accessibilityHint="Ketuk untuk memeriksa, menyimpan, atau menghapus"
                onPress={() => router.push({ pathname: '/scan/review', params: { id: r.id } })}
                style={{ minHeight: 48, justifyContent: 'center' }}
              >
                <Row label={label} hint={hint} value={r.total > 0 ? formatRupiah(r.total) : undefined} />
              </Tappable>
            );
          })}
        </Section>
      )}

      <Section title="Dompet">
        {(wallets.data ?? []).map((w) => (
          <Row key={w.id} label={w.name} value={formatRupiah(w.balance)} />
        ))}
        {hasBudget && (wallets.data ?? []).length > 1 && <Row label="Total" value={formatRupiah(total)} />}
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
          paddingTop: insets.top + (bp === 'expanded' ? spacing.xxxl : spacing.lg),
          paddingBottom: spacing.xxxl,
          gap: spacing.xl,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      >
        {wallets.isSuccess && wallets.data.length === 0 ? (
          <HeroCard>
            <EmptyState
              title="Mulai dengan satu dompet."
              hint="Dompet menyimpan saldo, misalnya tunai, rekening bank, atau e-wallet."
              action={<Button title="Buat dompet Tunai" onPress={() => createWallet.mutate({ name: 'Tunai', type: 'cash' })} loading={createWallet.isPending} />}
            />
          </HeroCard>
        ) : (
          <Columns
            left={
              <>
                {greeting}
                {hero}
              </>
            }
            right={details}
          />
        )}
      </ScrollView>
    </Screen>
  );
}
