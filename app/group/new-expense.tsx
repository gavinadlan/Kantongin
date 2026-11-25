import * as Crypto from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { FormScreen } from '@/components/FormScreen';
import { AmountInput, Body, Button, Card, Chip, FieldRow, Heading, Input, Label, Screen, Tappable } from '@/components/ui';
import { spacing, useTheme } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthProvider';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { useCreateSharedExpense, useGroupMembers } from '@/features/groups/api';
import {
  byItemInputFromForm,
  computeSplit,
  memberLabel,
  splitInputFromForm,
  type ItemForm,
  type SplitInput,
} from '@/features/groups/logic';
import type { Shares } from '@/features/groups/split';
import { formatAmountInput, formatRupiah, parseRupiah } from '@/lib/money';

type Method = 'equal' | 'percent' | 'exact' | 'by_item';
const METHODS: Array<{ id: Method; label: string }> = [
  { id: 'equal', label: 'Rata' },
  { id: 'percent', label: 'Persen' },
  { id: 'exact', label: 'Nominal' },
  { id: 'by_item', label: 'Per item' },
];

type ItemRow = ItemForm & { key: number };
let nextItemKey = 0;
const newItem = (): ItemRow => ({ key: nextItemKey++, name: '', priceText: '', memberIds: [] });

/** Label + isian rupiah (pajak, service, diskon); ketiganya sebaris di lebar >= 640 lewat FieldRow. */
function AmountField({
  label,
  value,
  onChange,
  onSubmit,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
}) {
  return (
    <View>
      <Label>{label}</Label>
      <Input
        accessibilityLabel={label}
        value={formatAmountInput(parseRupiah(value))}
        onChangeText={onChange}
        onSubmitEditing={onSubmit}
        placeholder="0"
        keyboardType="number-pad"
      />
    </View>
  );
}

export default function NewSharedExpenseScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  return (
    <RequireAuth next={`/group/new-expense?groupId=${encodeURIComponent(groupId ?? '')}`}>
      <NewSharedExpense />
    </RequireAuth>
  );
}

function NewSharedExpense() {
  const t = useTheme();
  const router = useRouter();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { session } = useAuth();
  const members = useGroupMembers(groupId);
  const create = useCreateSharedExpense();

  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [payerId, setPayerId] = useState<string | null>(null);
  // Semua anggota ikut kecuali yang dikeluarkan; anggota yang baru bergabung otomatis ikut.
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [method, setMethod] = useState<Method>('equal');
  const [percentText, setPercentText] = useState<Record<string, string>>({});
  const [shareText, setShareText] = useState<Record<string, string>>({});
  const [items, setItems] = useState<ItemRow[]>(() => [newItem()]);
  const [taxText, setTaxText] = useState('');
  const [serviceText, setServiceText] = useState('');
  const [discountText, setDiscountText] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Dibuat saat form dibuka: tekan Simpan lagi setelah gagal jaringan tidak menggandakan pengeluaran.
  const [clientId] = useState(() => Crypto.randomUUID());

  const list = members.data ?? [];
  const nameOf = (id: string) => {
    const m = list.find((x) => x.id === id);
    return m ? memberLabel(m, session?.user.id) : 'Anggota';
  };
  const payer = payerId ?? list.find((m) => m.user_id === session?.user.id)?.id;
  const included = list.filter((m) => !excluded.has(m.id));
  const total = parseRupiah(amountText);
  const byItem = method === 'by_item';
  const splitInput = (): SplitInput =>
    method === 'by_item'
      ? byItemInputFromForm({ items, taxText, serviceText, discountText })
      : splitInputFromForm({ method, total, memberIds: included.map((m) => m.id), percentText, amountText: shareText });

  // Pratinjau langsung. Error validasi dari split.ts/logic.ts tampil sebagai teks.
  let preview: { total: number; shares: Shares } | null = null;
  let previewError: string | null = null;
  const ready = byItem ? items.some((it) => parseRupiah(it.priceText) > 0) : total > 0;
  if (ready) {
    try {
      preview = computeSplit(splitInput(), payer);
    } catch (e) {
      previewError = e instanceof Error ? e.message : 'Periksa lagi pembagiannya.';
    }
  }
  // Per item: anggota yang menanggung item. Cara lain: peserta terpilih (dengan input persen/nominal).
  const rows = byItem ? list.filter((m) => preview?.shares[m.id] !== undefined) : included;
  const canSave = !!title.trim() && !!payer && preview !== null && preview.total > 0;

  function toggleParticipant(id: string) {
    const next = new Set(excluded);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExcluded(next);
  }

  const updateItem = (key: number, patch: Partial<ItemForm>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  function toggleAssignee(it: ItemRow, memberId: string) {
    const has = it.memberIds.includes(memberId);
    updateItem(it.key, { memberIds: has ? it.memberIds.filter((id) => id !== memberId) : [...it.memberIds, memberId] });
  }

  const close = () => (router.canGoBack() ? router.back() : router.replace(`/group/${groupId}`));
  // Enter di isian satu baris = Simpan, hanya bila isian valid dan tidak sedang menyimpan.
  const submit = () => {
    if (canSave && !create.isPending) save();
  };

  async function save() {
    setError(null);
    if (!payer) return setError('Pilih siapa yang membayar.');
    try {
      await create.mutateAsync({ ...splitInput(), groupId, paidBy: payer, title, clientId });
      // Dibuka langsung dari tautan (mis. setelah login) tidak punya halaman sebelumnya.
      if (router.canGoBack()) router.back();
      else router.replace(`/group/${groupId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan. Coba lagi.');
    }
  }

  if (!groupId || members.error || (members.data && list.length === 0)) {
    return (
      <Screen style={{ padding: spacing.lg }}>
        <Body style={{ color: t.expense }}>
          {members.error?.message ?? 'Grup tidak ditemukan. Buka formulir ini dari halaman grup.'}
        </Body>
      </Screen>
    );
  }
  if (!members.data) {
    return (
      <Screen style={{ padding: spacing.lg }}>
        <Body muted>Memuat...</Body>
      </Screen>
    );
  }

  return (
    <FormScreen title="Pengeluaran bersama" onClose={close}>
      <View>
        <Label>Judul</Label>
        <Input value={title} onChangeText={setTitle} placeholder="Mis. Makan malam" autoFocus onSubmitEditing={submit} />
      </View>

      {!byItem && (
        <AmountInput label="Jumlah" value={total} onChangeText={setAmountText} onSubmitEditing={submit} />
      )}

      <View>
        <Label>Dibayar oleh</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {list.map((m) => (
            <Chip key={m.id} label={nameOf(m.id)} selected={payer === m.id} onPress={() => setPayerId(m.id)} />
          ))}
        </View>
      </View>

      {!byItem && (
        <View>
          <Label>Ikut patungan</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {list.map((m) => (
              <Chip key={m.id} label={nameOf(m.id)} selected={!excluded.has(m.id)} onPress={() => toggleParticipant(m.id)} />
            ))}
          </View>
        </View>
      )}

      <View>
        <Label>Cara bagi</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {METHODS.map((x) => (
            <Chip key={x.id} label={x.label} selected={method === x.id} onPress={() => setMethod(x.id)} />
          ))}
        </View>
      </View>

      {byItem && (
        <View style={{ gap: spacing.md }}>
          <Label>Item (harga per baris struk)</Label>
          {items.map((it, i) => (
            <View
              key={it.key}
              style={{
                gap: spacing.sm,
                paddingTop: i ? spacing.md : 0,
                borderTopWidth: i ? 1 : 0,
                borderColor: t.border,
              }}
            >
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Input
                  accessibilityLabel={`Nama item ${i + 1}`}
                  value={it.name}
                  onChangeText={(name) => updateItem(it.key, { name })}
                  placeholder="Nama item"
                  style={{ flex: 1, paddingVertical: 8 }}
                />
                <Input
                  accessibilityLabel={`Harga item ${i + 1}`}
                  value={formatAmountInput(parseRupiah(it.priceText))}
                  onChangeText={(priceText) => updateItem(it.key, { priceText })}
                  placeholder="Harga"
                  keyboardType="number-pad"
                  style={{ width: 120, paddingVertical: 8 }}
                />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                <Chip
                  label="Semua"
                  selected={it.memberIds.length === list.length}
                  onPress={() =>
                    updateItem(it.key, { memberIds: it.memberIds.length === list.length ? [] : list.map((m) => m.id) })
                  }
                />
                {list.map((m) => (
                  <Chip
                    key={m.id}
                    label={nameOf(m.id)}
                    selected={it.memberIds.includes(m.id)}
                    onPress={() => toggleAssignee(it, m.id)}
                  />
                ))}
              </View>
              {items.length > 1 && (
                <Tappable
                  accessibilityLabel={`Hapus item ${i + 1}`}
                  onPress={() => setItems((prev) => prev.filter((x) => x.key !== it.key))}
                  style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}
                >
                  <Body style={{ color: t.expense, fontSize: 13 }}>Hapus item</Body>
                </Tappable>
              )}
            </View>
          ))}
          <Button variant="ghost" title="+ Tambah item" onPress={() => setItems((prev) => [...prev, newItem()])} />
          <FieldRow>
            <AmountField label="Pajak" value={taxText} onChange={setTaxText} onSubmit={submit} />
            <AmountField label="Service" value={serviceText} onChange={setServiceText} onSubmit={submit} />
            <AmountField label="Diskon" value={discountText} onChange={setDiscountText} onSubmit={submit} />
          </FieldRow>
        </View>
      )}

      <Card color={t.mint} style={{ gap: spacing.sm }}>
        <Heading style={{ color: t.onTile, fontSize: 16, lineHeight: 22, letterSpacing: 0 }}>Porsi tiap orang</Heading>
        {rows.map((m) => (
          <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Body style={{ flex: 1, color: t.onTile }}>{nameOf(m.id)}</Body>
            {method === 'percent' && (
              <Input
                accessibilityLabel={`Persen ${nameOf(m.id)}`}
                value={percentText[m.id] ?? ''}
                onChangeText={(v) => setPercentText({ ...percentText, [m.id]: v.replace(/[^0-9.,]/g, '') })}
                placeholder="%"
                keyboardType="decimal-pad"
                style={{ width: 80, paddingVertical: 8 }}
              />
            )}
            {method === 'exact' ? (
              <Input
                accessibilityLabel={`Nominal ${nameOf(m.id)}`}
                value={formatAmountInput(parseRupiah(shareText[m.id] ?? ''))}
                onChangeText={(v) => setShareText({ ...shareText, [m.id]: v })}
                placeholder="0"
                keyboardType="number-pad"
                style={{ width: 140, paddingVertical: 8 }}
              />
            ) : (
              <Body style={{ minWidth: 96, textAlign: 'right', fontWeight: '600', color: t.onTile }}>
                {preview ? formatRupiah(preview.shares[m.id] ?? 0) : '-'}
              </Body>
            )}
          </View>
        ))}
        {byItem && preview && (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Body style={{ flex: 1, fontWeight: '700', color: t.onTile }}>Total tagihan</Body>
            <Body style={{ fontWeight: '700', color: t.onTile }}>{formatRupiah(preview.total)}</Body>
          </View>
        )}
        {!ready && (
          <Body style={{ color: t.onTileMuted }}>{byItem ? 'Isi harga item untuk melihat porsi tiap orang.' : 'Isi jumlah untuk melihat porsi tiap orang.'}</Body>
        )}
        {previewError && <Body style={{ color: t.onTile, fontWeight: '600' }}>{previewError}</Body>}
      </Card>

      {preview && !title.trim() && <Body muted>Isi judul untuk menyimpan.</Body>}
      {error && <Body style={{ color: t.expense }}>{error}</Body>}
      <Button title="Simpan" onPress={save} loading={create.isPending} disabled={!canSave} />
    </FormScreen>
  );
}
