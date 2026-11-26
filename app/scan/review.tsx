import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, View } from 'react-native';
import { FormScreen } from '@/components/FormScreen';
import { Body, Button, Card, Chip, FieldRow, Input, Label, Money, Placeholder, Row, surface } from '@/components/ui';
import { radius, spacing, useTheme } from '@/constants/theme';
import { useReceipt } from '@/features/receipts/api';
import { reconcileReceipt } from '@/features/receipts/reconcile';
import { useCategories } from '@/features/transactions/api';
import { useWallets } from '@/features/wallets/api';
import { formatAmountInput, formatRupiah, parseRupiah, parseSignedRupiah } from '@/lib/money';

interface ItemDraft {
  key: number;
  name: string;
  price: string;
}

/** Isian uang kecil: tampil "15.000", disimpan sebagai teks agar bisa diketik bebas. */
function MoneyField({ label, value, onChange, signed }: { label: string; value: string; onChange: (v: string) => void; signed?: boolean }) {
  return (
    <View>
      <Label>{label}</Label>
      <Input
        accessibilityLabel={`${label} dalam rupiah`}
        value={value}
        onChangeText={(v) => onChange(signed ? v : formatAmountInput(parseRupiah(v)))}
        keyboardType={signed ? 'numbers-and-punctuation' : 'number-pad'}
        placeholder="0"
      />
    </View>
  );
}

export default function ScanReview() {
  const router = useRouter();
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const receipt = useReceipt(id);
  const categories = useCategories();
  const wallets = useWallets();

  const [ready, setReady] = useState(false);
  const [merchant, setMerchant] = useState('');
  const [date, setDate] = useState('');
  const [items, setItems] = useState<ItemDraft[]>([]);
  const [nextKey, setNextKey] = useState(0);
  const [tax, setTax] = useState('');
  const [service, setService] = useState('');
  const [discount, setDiscount] = useState('');
  const [rounding, setRounding] = useState('');
  const [total, setTotal] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [walletId, setWalletId] = useState<string | null>(null);

  // Isi form sekali dari hasil scan; setelah itu milik pengguna.
  useEffect(() => {
    const r = receipt.data;
    if (!r || ready) return;
    setMerchant(r.merchant ?? '');
    setDate(r.date ?? '');
    setItems(r.items.map((i, key) => ({ key, name: i.name, price: formatAmountInput(i.total_price) })));
    setNextKey(r.items.length);
    setTax(formatAmountInput(r.tax));
    setService(formatAmountInput(r.serviceCharge));
    setDiscount(formatAmountInput(r.discount));
    setRounding(r.rounding ? String(r.rounding) : '');
    setTotal(formatAmountInput(r.total));
    setCategoryId(r.categoryId);
    setReady(true);
  }, [receipt.data, ready]);

  useEffect(() => {
    if (!walletId && wallets.data?.length) setWalletId(wallets.data[0].id);
  }, [wallets.data, walletId]);

  const check = useMemo(
    () =>
      reconcileReceipt({
        items: items.map((i) => ({ total_price: parseRupiah(i.price) })),
        tax: parseRupiah(tax),
        serviceCharge: parseRupiah(service),
        discount: parseRupiah(discount),
        rounding: parseSignedRupiah(rounding),
        total: parseRupiah(total),
      }),
    [items, tax, service, discount, rounding, total],
  );

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const updateItem = (key: number, patch: Partial<ItemDraft>) =>
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const addItem = () => {
    setItems((list) => [...list, { key: nextKey, name: '', price: '' }]);
    setNextKey((k) => k + 1);
  };

  if (receipt.isError) {
    return (
      <FormScreen title="Periksa struk" onClose={close}>
        <Body style={{ color: t.expense }}>Struk tidak bisa dimuat. Periksa koneksi internet, lalu buka lagi.</Body>
        <Button title="Coba lagi" onPress={() => receipt.refetch()} />
      </FormScreen>
    );
  }
  if (!receipt.data || !ready) {
    return (
      <FormScreen title="Periksa struk" onClose={close}>
        <Placeholder rows={4} />
      </FormScreen>
    );
  }

  const r = receipt.data;
  const expenseCategories = (categories.data ?? []).filter((c) => c.type === 'expense');

  return (
    <FormScreen title="Periksa struk" onClose={close}>
      {r.status !== 'needs_review' && (
        <Card color={t.peach}>
          <Body style={{ color: t.onTile }}>
            {r.status === 'failed'
              ? 'Struk tidak terbaca, isi manual atau foto ulang'
              : r.status === 'confirmed'
                ? 'Struk ini sudah disimpan sebagai transaksi.'
                : 'Struk masih dibaca. Tunggu sebentar, lalu buka lagi.'}
          </Body>
        </Card>
      )}

      <Body muted>Periksa hasil bacaan dan perbaiki bila ada yang salah.</Body>

      {r.imageUrl ? (
        <View style={[surface(t, t.card, 3, radius.lg), { overflow: 'hidden', height: 280 }]}>
          <Image source={{ uri: r.imageUrl }} style={{ flex: 1 }} resizeMode="contain" accessibilityLabel="Foto struk" />
        </View>
      ) : (
        <Body muted>Foto struk tidak bisa ditampilkan.</Body>
      )}

      <FieldRow>
        <View>
          <Label>Toko</Label>
          <Input value={merchant} onChangeText={setMerchant} placeholder="Mis. Indomaret" />
        </View>
        <View>
          <Label>Tanggal (TTTT-BB-HH)</Label>
          <Input value={date} onChangeText={setDate} placeholder="2026-11-26" keyboardType="numbers-and-punctuation" />
        </View>
      </FieldRow>

      <View style={{ gap: spacing.md }}>
        <Label>Item</Label>
        {items.length === 0 && <Body muted>Belum ada item. Tambahkan bila perlu.</Body>}
        {items.map((item) => (
          <View key={item.key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Input
              style={{ flex: 2, minWidth: 0 }}
              accessibilityLabel="Nama item"
              value={item.name}
              onChangeText={(name) => updateItem(item.key, { name })}
              placeholder="Nama item"
            />
            <Input
              style={{ flex: 1, minWidth: 0 }}
              accessibilityLabel="Harga item dalam rupiah"
              value={item.price}
              onChangeText={(v) => updateItem(item.key, { price: formatAmountInput(parseRupiah(v)) })}
              keyboardType="number-pad"
              placeholder="0"
            />
            <Button small variant="text" danger title="Hapus" onPress={() => setItems((list) => list.filter((i) => i.key !== item.key))} />
          </View>
        ))}
        <Button small variant="ghost" title="Tambah item" onPress={addItem} />
      </View>

      <FieldRow>
        <MoneyField label="Pajak" value={tax} onChange={setTax} />
        <MoneyField label="Service" value={service} onChange={setService} />
      </FieldRow>
      <FieldRow>
        <MoneyField label="Diskon" value={discount} onChange={setDiscount} />
        <MoneyField label="Pembulatan (boleh minus)" value={rounding} onChange={setRounding} signed />
      </FieldRow>
      <MoneyField label="Total dibayar" value={total} onChange={setTotal} />

      {/* Selisih sampai Rp100 dianggap pembulatan, bukan kesalahan. */}
      {check.ok ? (
        <Row label="Total cocok dengan item + pajak" value={<Money value={check.expectedTotal} />} />
      ) : (
        <Card color={t.yellow} style={{ gap: spacing.xs }}>
          <Body style={{ color: t.onTile, fontWeight: '600' }}>Total tidak sama dengan jumlah item + pajak, periksa lagi</Body>
          <Body style={{ color: t.onTile }}>
            Hitungan: {formatRupiah(check.expectedTotal)}, selisih {formatRupiah(Math.abs(check.diff))}.
          </Body>
        </Card>
      )}

      <View>
        <Label>Kategori</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {expenseCategories.map((c) => (
            <Chip key={c.id} label={c.name} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
          ))}
        </View>
      </View>

      <View>
        <Label>Dompet</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {(wallets.data ?? []).map((w) => (
            <Chip key={w.id} label={w.name} selected={walletId === w.id} onPress={() => setWalletId(w.id)} />
          ))}
        </View>
      </View>

      {/* B6: membuat transaksi dari struk ini. */}
      <Button title="Simpan sebagai transaksi" onPress={() => {}} disabled />
      <Body muted>Menyimpan struk sebagai transaksi segera hadir. Untuk sekarang, catat lewat Catat transaksi.</Body>
      <Button variant="ghost" title="Catat transaksi" onPress={() => router.replace('/transaction/new')} />
    </FormScreen>
  );
}
