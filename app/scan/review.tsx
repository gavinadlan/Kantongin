import { useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { FormScreen } from '@/components/FormScreen';
import { Body, Button, Card, Chip, ConfirmButtons, FieldRow, Input, Label, Money, Placeholder, Row, surface } from '@/components/ui';
import { radius, spacing, useTheme } from '@/constants/theme';
import { saveReceiptDraft, useConfirmReceipt, useDeleteReceipt, useReceipt } from '@/features/receipts/api';
import type { ReceiptForm } from '@/features/receipts/logic';
import { reconcileReceipt } from '@/features/receipts/reconcile';
import { useCategories } from '@/features/transactions/api';
import { useWallets } from '@/features/wallets/api';
import { formatAmountInput, formatRupiah, parseRupiah, parseSignedRupiah } from '@/lib/money';

interface ItemDraft {
  /** id baris receipt_items; item baru diberi UUID di sini. */
  id: string;
  name: string;
  price: string;
}

/** Jeda setelah ketikan terakhir sebelum isian disimpan otomatis. */
const AUTOSAVE_MS = 800;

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
  const qc = useQueryClient();
  const confirmReceipt = useConfirmReceipt();
  const deleteReceipt = useDeleteReceipt();

  const [ready, setReady] = useState(false);
  const [merchant, setMerchant] = useState('');
  const [date, setDate] = useState('');
  const [items, setItems] = useState<ItemDraft[]>([]);
  const [tax, setTax] = useState('');
  const [service, setService] = useState('');
  const [discount, setDiscount] = useState('');
  const [rounding, setRounding] = useState('');
  const [total, setTotal] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [walletId, setWalletId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // Satu client_id per layar: tekan ulang atau coba lagi setelah gagal memakai id yang sama.
  const [clientId] = useState(() => Crypto.randomUUID());

  // Isi form sekali dari hasil scan; setelah itu milik pengguna.
  useEffect(() => {
    const r = receipt.data;
    if (!r || ready) return;
    setMerchant(r.merchant ?? '');
    setDate(r.date ?? '');
    setItems(r.items.map((i) => ({ id: i.id, name: i.name, price: formatAmountInput(i.total_price) })));
    setTax(formatAmountInput(r.tax));
    setService(formatAmountInput(r.serviceCharge));
    setDiscount(formatAmountInput(r.discount));
    setRounding(r.rounding ? String(r.rounding) : '');
    setTotal(formatAmountInput(r.total));
    setCategoryId(r.categoryId);
    setWalletId(r.walletId);
    setReady(true);
  }, [receipt.data, ready]);

  // Dompet tersimpan sudah tidak ada (atau belum dipilih): pakai dompet pertama.
  useEffect(() => {
    const list = wallets.data;
    if (ready && list?.length && !list.some((w) => w.id === walletId)) setWalletId(list[0].id);
  }, [ready, wallets.data, walletId]);

  const form: ReceiptForm = useMemo(
    () => ({ merchant, date, items, tax, service, discount, rounding, total, categoryId, walletId }),
    [merchant, date, items, tax, service, discount, rounding, total, categoryId, walletId],
  );

  // Simpan otomatis ke database, agar isian tidak hilang saat layar ditutup. Penyimpanan diantrekan satu per satu;
  // isian yang belum sempat tersimpan dikirim saat layar ditutup. Berhenti setelah disimpan sebagai transaksi atau dihapus.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef<ReceiptForm | null>(null);
  const saved = useRef<string | null>(null);
  const done = useRef(false);
  const editable = ready && receipt.data?.status !== 'confirmed';
  const flush = () => {
    const f = pending.current;
    const r = receipt.data;
    pending.current = null;
    if (!f || !r || done.current) return queue.current;
    const snapshot = JSON.stringify(f);
    queue.current = queue.current.then(() =>
      saveReceiptDraft(r.id, f, r.raw).then(
        () => {
          saved.current = snapshot;
          setDraftError(null);
        },
        (e: Error) => setDraftError(e.message),
      ),
    );
    return queue.current;
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;

  useEffect(() => {
    if (!editable) return;
    const snapshot = JSON.stringify(form);
    if (saved.current === null) saved.current = snapshot; // isian awal = yang sudah ada di database
    if (snapshot === saved.current) return;
    pending.current = form;
    const timer = setTimeout(() => flushRef.current(), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [editable, form]);

  // Saat layar ditutup: kirim sisa isian, lalu segarkan daftar struk di Beranda.
  useEffect(() => () => void flushRef.current().then(() => qc.invalidateQueries({ queryKey: ['receipts', 'open'] })), [qc]);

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
  const updateItem = (id: string, patch: Partial<ItemDraft>) =>
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const addItem = () => setItems((list) => [...list, { id: Crypto.randomUUID(), name: '', price: '' }]);

  // Kunci sinkron: tekan kedua sebelum tombol sempat nonaktif tidak menjalankan apa pun.
  const lock = useRef(false);
  const [working, setWorking] = useState<'confirm' | 'delete' | null>(null);

  async function run(kind: 'confirm' | 'delete') {
    const r = receipt.data;
    if (!r || lock.current) return;
    lock.current = true;
    setWorking(kind);
    setError(null);
    pending.current = null;
    if (kind === 'delete') done.current = true;
    try {
      await queue.current; // tunggu simpan otomatis yang sedang berjalan
      if (kind === 'confirm') await confirmReceipt.mutateAsync({ id: r.id, form, raw: r.raw, clientId });
      else await deleteReceipt.mutateAsync({ id: r.id, imagePath: r.imagePath });
      done.current = true;
      close();
    } catch (e) {
      done.current = false;
      setError(e instanceof Error ? e.message : 'Gagal menyimpan. Periksa koneksi internet, lalu coba lagi.');
    } finally {
      lock.current = false;
      setWorking(null);
    }
  }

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
                : 'Struk ini belum selesai dibaca. Isi sendiri di bawah, atau hapus lalu scan ulang.'}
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
          <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Input
              style={{ flex: 2, minWidth: 0 }}
              accessibilityLabel="Nama item"
              value={item.name}
              onChangeText={(name) => updateItem(item.id, { name })}
              placeholder="Nama item"
            />
            <Input
              style={{ flex: 1, minWidth: 0 }}
              accessibilityLabel="Harga item dalam rupiah"
              value={item.price}
              onChangeText={(v) => updateItem(item.id, { price: formatAmountInput(parseRupiah(v)) })}
              keyboardType="number-pad"
              placeholder="0"
            />
            <Button small variant="text" danger title="Hapus" onPress={() => setItems((list) => list.filter((i) => i.id !== item.id))} />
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

      {draftError && <Body muted>{draftError}</Body>}
      {error && <Body style={{ color: t.expense }}>{error}</Body>}

      {r.status !== 'confirmed' && (
        <>
          <Button title="Simpan sebagai transaksi" onPress={() => run('confirm')} loading={working === 'confirm'} disabled={!!working} />
          <Body muted>Dicatat sebagai satu pengeluaran sebesar total dibayar. Isian struk tersimpan otomatis.</Body>
          {confirmingDelete ? (
            <View style={{ gap: spacing.sm }}>
              <Body>Hapus struk ini beserta fotonya?</Body>
              <ConfirmButtons
                title="Ya, hapus"
                onConfirm={() => run('delete')}
                onCancel={() => setConfirmingDelete(false)}
                loading={working === 'delete'}
              />
            </View>
          ) : (
            <Button variant="text" danger title="Hapus struk" onPress={() => setConfirmingDelete(true)} disabled={!!working} />
          )}
        </>
      )}
    </FormScreen>
  );
}
