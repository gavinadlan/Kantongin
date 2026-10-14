import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { FormScreen } from '@/components/FormScreen';
import { Body, Button, Chip, FieldRow, Input, Label } from '@/components/ui';
import { spacing, useTheme } from '@/constants/theme';
import { useBudgets } from '@/features/budgets/api';
import { expenseByCategory, previewSpend } from '@/features/budgets/logic';
import { useAddTransaction, useCategories, useTransactions } from '@/features/transactions/api';
import { useWallets } from '@/features/wallets/api';
import { periodFor } from '@/lib/date';
import { formatAmountInput, parseRupiah } from '@/lib/money';
import type { TxnType } from '@/types/database';

export default function NewTransaction() {
  const router = useRouter();
  const wallets = useWallets();
  const categories = useCategories();
  const add = useAddTransaction();
  const t = useTheme();
  const period = useMemo(() => periodFor(new Date()), []);
  const budgets = useBudgets(period.monthKey);
  const monthTxns = useTransactions(period.start, period.end);

  const [type, setType] = useState<Exclude<TxnType, 'transfer'>>('expense');
  const [amountText, setAmountText] = useState('');
  const [walletId, setWalletId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [merchant, setMerchant] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const amount = parseRupiah(amountText);
  const visibleCategories = useMemo(() => (categories.data ?? []).filter((c) => c.type === type), [categories.data, type]);

  // Pratinjau dampak pengeluaran ini ke budget kategorinya
  const budgetHint = useMemo(() => {
    if (type !== 'expense' || !categoryId || amount <= 0) return null;
    const b = budgets.data?.find((x) => x.category_id === categoryId);
    if (!b) return null;
    const spent = expenseByCategory(monthTxns.data ?? [])[categoryId] ?? 0;
    return previewSpend(spent, b.amount, amount);
  }, [type, categoryId, amount, budgets.data, monthTxns.data]);

  // Pilih dompet pertama otomatis
  useEffect(() => {
    if (!walletId && wallets.data && wallets.data.length > 0) setWalletId(wallets.data[0].id);
  }, [wallets.data, walletId]);

  // Kategori harus sesuai jenis transaksi
  useEffect(() => {
    if (categoryId && !visibleCategories.some((c) => c.id === categoryId)) setCategoryId(null);
  }, [visibleCategories, categoryId]);

  async function save() {
    setError(null);
    if (!walletId) return setError('Buat dompet dulu di Beranda.');
    if (amount <= 0) return setError('Isi jumlah lebih dari 0.');
    try {
      await add.mutateAsync({
        wallet_id: walletId,
        type,
        amount,
        category_id: categoryId,
        merchant: merchant.trim() || null,
        note: note.trim() || null,
        occurred_at: new Date().toISOString(),
      });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan');
    }
  }

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  // Enter di isian satu baris = Simpan (sekali saja selama masih menyimpan).
  const submit = () => {
    if (!add.isPending) save();
  };

  return (
    <FormScreen title="Catat transaksi" onClose={close}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Chip label="Pengeluaran" selected={type === 'expense'} onPress={() => setType('expense')} />
        <Chip label="Pemasukan" selected={type === 'income'} onPress={() => setType('income')} />
      </View>

      <View>
        <Label>Jumlah (Rp)</Label>
        <Input
          value={formatAmountInput(amount)}
          onChangeText={setAmountText}
          placeholder="0"
          keyboardType="number-pad"
          style={{ fontSize: 28, fontWeight: '700' }}
          autoFocus
          onSubmitEditing={submit}
        />
      </View>

      <View>
        <Label>Dompet</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {(wallets.data ?? []).map((w) => (
            <Chip key={w.id} label={w.name} selected={walletId === w.id} onPress={() => setWalletId(w.id)} />
          ))}
        </View>
      </View>

      <View>
        <Label>Kategori</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {visibleCategories.map((c) => (
            <Chip key={c.id} label={c.name} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
          ))}
        </View>
      </View>

      {budgetHint && budgetHint.level !== 'ok' && (
        <Body style={{ color: budgetHint.level === 'over' ? t.expense : t.warn }}>{budgetHint.message}</Body>
      )}
      {budgetHint && budgetHint.level === 'ok' && <Body muted>{budgetHint.message}</Body>}

      <FieldRow>
        <View>
          <Label>Toko atau penerima (opsional)</Label>
          <Input value={merchant} onChangeText={setMerchant} placeholder="Mis. Indomaret" onSubmitEditing={submit} />
        </View>
        <View>
          <Label>Catatan (opsional)</Label>
          <Input value={note} onChangeText={setNote} placeholder="Mis. belanja mingguan" onSubmitEditing={submit} />
        </View>
      </FieldRow>

      {error && <Body style={{ color: t.expense }}>{error}</Body>}
      <Button title="Simpan" onPress={save} loading={add.isPending} disabled={amount <= 0} />
    </FormScreen>
  );
}
