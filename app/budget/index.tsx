import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Body, Button, Card, Input, Label, ProgressBar, Screen } from '@/components/ui';
import { spacing, useTheme } from '@/constants/theme';
import { useBudgets, useCopyBudgets, useDeleteBudget, useSaveBudget } from '@/features/budgets/api';
import { BudgetBar, levelColor } from '@/features/budgets/BudgetBar';
import { buildBudgetRows, expenseByCategory, statusText, totalsOf } from '@/features/budgets/logic';
import { useCategories, useTransactions } from '@/features/transactions/api';
import { periodFor, periodLabel, shiftPeriod } from '@/lib/date';
import { formatAmountInput, formatRupiah, parseRupiah } from '@/lib/money';

export default function BudgetScreen() {
  const t = useTheme();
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

  function editor(categoryId: string, budgetId?: string) {
    return (
      <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
        <Label>Budget bulan ini (Rp)</Label>
        <Input
          value={formatAmountInput(amount)}
          onChangeText={setText}
          placeholder="Mis. 1.500.000"
          keyboardType="number-pad"
          autoFocus
        />
        {error && <Body style={{ color: t.expense }}>{error}</Body>}
        <Button title="Simpan" onPress={() => onSave(categoryId)} loading={save.isPending} disabled={amount <= 0} />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button variant="ghost" title="Batal" onPress={() => setEditing(null)} />
          </View>
          {budgetId && (
            <View style={{ flex: 1 }}>
              <Button variant="ghost" title="Hapus budget" onPress={() => onDelete(budgetId)} loading={del.isPending} />
            </View>
          )}
        </View>
      </View>
    );
  }

  const loading = categories.isLoading || budgets.isLoading;

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }} keyboardShouldPersistTaps="handled">
          <Body muted>
            Budget {periodLabel(period)}. Peringatan muncul saat terpakai 80% dan saat melewati batas.
          </Body>

          {rows.length > 0 && (
            <Card>
              <Label>Total budget</Label>
              <Body style={{ fontSize: 22, fontWeight: '700' }}>
                {formatRupiah(totals.spent)} <Body muted>dari {formatRupiah(totals.budget)}</Body>
              </Body>
              <View style={{ marginVertical: spacing.sm }}>
                <ProgressBar ratio={totals.ratio} color={levelColor(totals.level, t)} />
              </View>
              <Body style={{ color: totals.level === 'ok' ? t.muted : levelColor(totals.level, t) }}>
                {statusText(totals)}
              </Body>
            </Card>
          )}

          {canCopy && (
            <Card>
              <Body style={{ marginBottom: spacing.sm }}>
                Belum ada budget bulan ini. Salin dari {periodLabel(prev)} ({prevBudgets.data?.length} kategori)?
              </Body>
              <Button
                title={`Salin budget ${periodLabel(prev)}`}
                onPress={() => copy.mutate({ fromMonthKey: prev.monthKey, toMonthKey: period.monthKey })}
                loading={copy.isPending}
              />
            </Card>
          )}

          {loading && <Body muted>Memuat...</Body>}

          {rows.map((row) => (
            <Card key={row.categoryId}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Ubah budget ${row.name}`} onPress={() => startEdit(row.categoryId)}>
                <BudgetBar {...row} />
              </Pressable>
              {editing === row.categoryId && editor(row.categoryId, row.budgetId)}
            </Card>
          ))}

          {unset.length > 0 && <Label>Belum diatur</Label>}
          {unset.map((c) => (
            <Card key={c.id}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Atur budget ${c.name}`}
                onPress={() => startEdit(c.id)}
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <Body style={{ fontWeight: '600' }}>{c.name}</Body>
                <Body style={{ color: t.primary, fontWeight: '600' }}>Atur</Body>
              </Pressable>
              {editing === c.id && editor(c.id)}
            </Card>
          ))}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
