import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import {
  Body,
  Button,
  Card,
  Columns,
  ConfirmButtons,
  H1,
  Heading,
  HeroCard,
  Input,
  Label,
  Money,
  Placeholder,
  ProgressBar,
  Screen,
  Section,
  surface,
  Tappable,
  useEscapeKey,
} from '@/components/ui';
import { spacing, useBreakpoint, useTheme } from '@/constants/theme';
import { useBudgets, useCopyBudgets, useDeleteBudget, useSaveBudget } from '@/features/budgets/api';
import { BudgetBar, levelColor } from '@/features/budgets/BudgetBar';
import { buildBudgetRows, expenseByCategory, statusText, totalsOf } from '@/features/budgets/logic';
import { useCategories, useTransactions } from '@/features/transactions/api';
import { periodFor, periodLabel, shiftPeriod } from '@/lib/date';
import { formatAmountInput, formatRupiah, parseRupiah } from '@/lib/money';

export default function BudgetScreen() {
  const t = useTheme();
  const bp = useBreakpoint();
  const period = useMemo(() => periodFor(new Date()), []);
  const prev = useMemo(() => shiftPeriod(period, -1), [period]);

  const categories = useCategories();
  const budgets = useBudgets(period.monthKey);
  const prevBudgets = useBudgets(prev.monthKey);
  const txns = useTransactions(period.start, period.end);
  const save = useSaveBudget();
  const del = useDeleteBudget();
  const copy = useCopyBudgets();

  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const expenseCats = (categories.data ?? []).filter((c) => c.type === 'expense');
  const rows = buildBudgetRows(expenseCats, budgets.data ?? [], expenseByCategory(txns.data ?? []));
  const rowByCat = new Map(rows.map((r) => [r.categoryId, r]));
  const totals = totalsOf(rows);
  const unset = expenseCats.filter((c) => !rowByCat.has(c.id));
  const canCopy = rows.length === 0 && (prevBudgets.data?.length ?? 0) > 0;
  const amount = parseRupiah(text);

  function startEdit(categoryId: string) {
    const row = rowByCat.get(categoryId);
    setEditing(categoryId);
    setText(row ? String(row.budget) : '');
    setError(null);
  }

  async function onSave(categoryId: string) {
    setError(null);
    if (amount <= 0) return setError('Isi budget lebih dari 0.');
    try {
      await save.mutateAsync({ categoryId, monthKey: period.monthKey, amount });
      setEditing(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan');
    }
  }

  async function onDelete(budgetId: string) {
    setError(null);
    try {
      await del.mutateAsync(budgetId);
      setEditing(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menghapus');
    }
  }

  function toggleEdit(categoryId: string) {
    if (editing === categoryId) return cancel();
    startEdit(categoryId);
    setConfirmDelete(false);
  }

  function cancel() {
    setEditing(null);
    setConfirmDelete(false);
    setError(null);
  }
  useEscapeKey(editing ? cancel : null);

  // Pengedit di bawah baris terpilih (satu terbuka). Lebar >= 640: isian dan Simpan sebaris.
  function editor(categoryId: string, name: string, budgetId?: string) {
    const inline = bp !== 'compact';
    const submit = () => {
      if (amount > 0 && !save.isPending) onSave(categoryId);
    };
    return (
      <View style={{ gap: spacing.sm }}>
        <Label>Budget {name} bulan ini (Rp)</Label>
        <View style={inline ? { flexDirection: 'row', gap: spacing.sm } : { gap: spacing.sm }}>
          <View style={inline ? { flex: 1 } : undefined}>
            <Input
              value={formatAmountInput(amount)}
              onChangeText={setText}
              placeholder="Mis. 1.500.000"
              keyboardType="number-pad"
              autoFocus
              onSubmitEditing={submit}
            />
          </View>
          <Button title="Simpan" onPress={() => onSave(categoryId)} loading={save.isPending} disabled={amount <= 0} />
        </View>
        {error && <Body style={{ color: t.expense }}>{error}</Body>}
        {confirmDelete && budgetId ? (
          <>
            <Body>Hapus budget {name}? Kategori ini kembali ke daftar belum diatur.</Body>
            <ConfirmButtons title="Ya, hapus" onConfirm={() => onDelete(budgetId)} onCancel={() => setConfirmDelete(false)} loading={del.isPending} />
          </>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginLeft: -spacing.md }}>
            <Button variant="text" title="Batal" onPress={cancel} />
            {budgetId && <Button variant="text" danger title="Hapus budget" onPress={() => setConfirmDelete(true)} />}
          </View>
        )}
      </View>
    );
  }

  const loading = categories.isLoading || budgets.isLoading;
  const divider = (i: number) => (i > 0 ? { borderTopWidth: 1, borderColor: t.border, paddingTop: spacing.sm } : null);

  const hero = (
    <HeroCard style={{ gap: spacing.md }}>
      <Body muted>Total budget bulan ini</Body>
      {rows.length > 0 ? (
        <>
          <Money value={totals.budget} size={44} />
          <ProgressBar
            ratio={totals.ratio}
            color={totals.level === 'ok' ? t.accent : levelColor(totals.level, t)}
            height={10}
            animate
            coin
          />
          <View>
            <Body style={{ color: totals.level === 'ok' ? t.muted : levelColor(totals.level, t) }}>{statusText(totals)}</Body>
            <Body muted>Terpakai {formatRupiah(totals.spent)}</Body>
          </View>
        </>
      ) : (
        <>
          <Money value={0} size={44} />
          <Body muted>
            {canCopy
              ? `Salin budget ${periodLabel(prev)} (${prevBudgets.data?.length} kategori), atau atur per kategori di daftar.`
              : 'Belum ada budget. Pilih kategori di daftar untuk mengatur yang pertama.'}
          </Body>
        </>
      )}
      {canCopy && (
        <View style={{ marginTop: spacing.sm }}>
          <Button
            title={`Salin budget ${periodLabel(prev)}`}
            onPress={() => copy.mutate({ fromMonthKey: prev.monthKey, toMonthKey: period.monthKey })}
            loading={copy.isPending}
          />
        </View>
      )}
    </HeroCard>
  );

  const list = loading ? (
    <Card>
      <Placeholder rows={4} />
    </Card>
  ) : (
    <>
      {rows.length > 0 && (
        <View style={{ gap: spacing.md }}>
          <Heading>Sudah diatur</Heading>
          {rows.map((row) => {
            const over = row.level === 'over';
            return (
              <View key={row.categoryId} style={{ gap: spacing.md }}>
                <Tappable
                  accessibilityLabel={`Ubah budget ${row.name}, terpakai ${formatRupiah(row.spent)} dari ${formatRupiah(row.budget)}, ${statusText(row)}`}
                  accessibilityState={{ expanded: editing === row.categoryId }}
                  onPress={() => toggleEdit(row.categoryId)}
                  style={[surface(t, over ? t.peach : undefined), { padding: spacing.lg }]}
                >
                  <BudgetBar {...row} onTile={over} />
                </Tappable>
                {/* Pengedit di kartu putih sendiri, agar teksnya terbaca di bawah kartu peach. */}
                {editing === row.categoryId && <Card>{editor(row.categoryId, row.name, row.budgetId)}</Card>}
              </View>
            );
          })}
        </View>
      )}
      {unset.length > 0 && (
        <Section title="Belum diatur">
          {unset.map((c, i) => (
            <View key={c.id} style={[{ gap: spacing.sm }, divider(i)]}>
              <Tappable
                accessibilityLabel={`Atur budget ${c.name}`}
                onPress={() => toggleEdit(c.id)}
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 }}
              >
                <Body style={{ fontWeight: '600' }}>{c.name}</Body>
                <Body style={{ fontWeight: '600' }}>Atur</Body>
              </Tappable>
              {editing === c.id && editor(c.id, c.name)}
            </View>
          ))}
        </Section>
      )}
    </>
  );

  return (
    <Screen wide>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: bp === 'compact' ? spacing.lg : spacing.xl,
            paddingTop: bp === 'expanded' ? spacing.xxxl : spacing.lg,
            paddingBottom: spacing.xxxl,
            gap: spacing.xl,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <H1>Budget {periodLabel(period)}</H1>
          <Columns
            left={
              <View style={{ gap: spacing.md }}>
                {hero}
                <Body muted style={{ fontSize: 13, paddingHorizontal: spacing.inset }}>
                  Peringatan muncul saat terpakai 80% dan saat melewati batas.
                </Body>
              </View>
            }
            right={list}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
