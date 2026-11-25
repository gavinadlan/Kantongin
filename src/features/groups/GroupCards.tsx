import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import { ReactNode, useState } from 'react';
import { Share, View } from 'react-native';
import { Body, Button, Chip, ConfirmButtons, HeroCard, InitialBadge, Input, Label, Money, Pill, Row, Section, Tappable } from '@/components/ui';
import { spacing, useTheme } from '@/constants/theme';
import { formatDateShort } from '@/lib/date';
import { formatRupiah } from '@/lib/money';
import type { Group } from '@/types/database';
import {
  useAddGuest,
  useCancelSettlement,
  useClaimGuest,
  useCreateSettlement,
  useDeleteSharedExpense,
  type GroupMemberRecord,
  type SettlementRecord,
  type SharedExpenseRecord,
} from './api';
import {
  balanceText,
  canCancelSettlement,
  canDeleteExpense,
  canMarkSettled,
  claimGuestMessage,
  claimTargets,
  debtPlan,
} from './logic';
import type { Shares, Transfer } from './split';

type NameOf = (memberId: string) => string;

/** Hal utama layar grup: saldo Anda di grup ini, dengan `action` (Tambah pengeluaran) di bawahnya. */
export function BalanceHero({ balances, myMemberId, action }: { balances: Shares; myMemberId?: string; action?: ReactNode }) {
  const t = useTheme();
  const mine = myMemberId ? (balances[myMemberId] ?? 0) : 0;
  return (
    <HeroCard color={mine > 0 ? t.mint : mine < 0 ? t.peach : t.sky} style={{ gap: spacing.md }}>
      <Body style={{ color: t.onTileMuted }}>Saldo Anda di grup ini</Body>
      <Money value={Math.abs(mine)} size={44} color={t.onTile} />
      <Body style={{ color: t.onTile, fontWeight: '600' }}>
        {mine > 0 ? 'akan Anda terima' : mine < 0 ? 'harus Anda bayar' : 'Lunas, tidak ada utang.'}
      </Body>
      {action ? <View style={{ marginTop: spacing.sm }}>{action}</View> : null}
    </HeroCard>
  );
}

/**
 * Bagian datar di bawah hero: saran pelunasan (simplifyDebts) dengan Tandai lunas, saldo anggota lain,
 * dan riwayat pelunasan yang bisa dibatalkan.
 */
export function BalanceCard({
  group,
  balances,
  settlements,
  nameOf,
  myMemberId,
  myUserId,
  guestIds,
  onReload,
}: {
  group: Group;
  balances: Shares;
  settlements: SettlementRecord[];
  nameOf: NameOf;
  myMemberId?: string;
  myUserId?: string;
  guestIds: ReadonlySet<string>;
  onReload: () => void;
}) {
  const t = useTheme();
  const settle = useCreateSettlement();
  const cancel = useCancelSettlement();
  // Satu konfirmasi terbuka: kunci transfer (`from>to`) atau id pelunasan.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Satu id per konfirmasi Tandai lunas: tekan ulang setelah gagal jaringan tidak mencatat dua kali.
  const [settleId, setSettleId] = useState(() => Crypto.randomUUID());
  const owing = Object.entries(balances).filter(([, v]) => v !== 0);
  const plan = debtPlan(balances);

  async function markSettled(tr: Transfer) {
    setError(null);
    try {
      await settle.mutateAsync({ groupId: group.id, fromMember: tr.from, toMember: tr.to, amount: tr.amount, clientId: settleId });
      setConfirming(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mencatat pelunasan. Coba lagi.');
    }
  }

  function toggle(key: string) {
    setConfirming(confirming === key ? null : key);
    setError(null);
  }

  async function cancelSettlement(settlementId: string) {
    setError(null);
    try {
      await cancel.mutateAsync({ groupId: group.id, settlementId });
      setConfirming(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal membatalkan. Periksa koneksi lalu coba lagi.');
    }
  }

  const errorText = error && <Body style={{ color: t.expense }}>{error}</Body>;

  const others = owing.filter(([id]) => id !== myMemberId);

  return (
    <>

      {plan === null && (
        <View style={{ gap: spacing.sm }}>
          <Body style={{ color: t.expense }}>
            Data grup tidak seimbang, jadi saran pelunasan belum bisa dihitung. Tekan Muat ulang. Bila pesan ini tetap muncul,
            ada pengeluaran yang porsinya tidak lengkap.
          </Body>
          <Button variant="ghost" title="Muat ulang" onPress={onReload} />
        </View>
      )}

      {plan && plan.length > 0 && (
        <Section title="Saran pelunasan">
          {plan.map((tr, i) => {
            const key = `${tr.from}>${tr.to}`;
            const canMark = canMarkSettled(tr, myMemberId, guestIds);
            return (
              <View key={key} style={[{ gap: spacing.sm }, i > 0 && { borderTopWidth: 1, borderColor: t.border, paddingTop: spacing.md }]}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md }}>
                  <View style={{ flex: 1, minWidth: 150 }}>
                    <Body>
                      {nameOf(tr.from)} membayar {nameOf(tr.to)}
                    </Body>
                    <Money value={tr.amount} size={22} />
                  </View>
                  {canMark && confirming !== key && (
                    <Button
                      variant="ghost"
                      small
                      title="Tandai lunas"
                      onPress={() => {
                        setSettleId(Crypto.randomUUID());
                        toggle(key);
                      }}
                    />
                  )}
                </View>
                {canMark && confirming === key && (
                  <>
                    {errorText}
                    <ConfirmButtons
                      title="Ya, sudah dibayar"
                      onConfirm={() => markSettled(tr)}
                      onCancel={() => setConfirming(null)}
                      loading={settle.isPending}
                    />
                  </>
                )}
              </View>
            );
          })}
        </Section>
      )}

      {others.length > 0 && (
        <Section title="Saldo anggota">
          {others.map(([id, v]) => (
            <Row key={id} label={nameOf(id)} value={balanceText(v)} valueColor={v > 0 ? t.income : t.expense} />
          ))}
        </Section>
      )}

      {settlements.length > 0 && (
        <Section title="Riwayat pelunasan">
          {settlements.map((s) => (
            <View key={s.id} style={{ gap: spacing.sm }}>
              <Tappable
                accessibilityRole="button"
                accessibilityLabel={`${nameOf(s.from_member)} membayar ${nameOf(s.to_member)} ${formatRupiah(s.amount)}`}
                accessibilityHint="Ketuk untuk membatalkan"
                onPress={() => toggle(s.id)}
              >
                <Row
                  label={`${nameOf(s.from_member)} membayar ${nameOf(s.to_member)}`}
                  hint={formatDateShort(s.settled_at)}
                  value={formatRupiah(s.amount)}
                />
              </Tappable>
              {confirming === s.id &&
                (canCancelSettlement(s, group.owner_id, myUserId, myMemberId) ? (
                  <>
                    <Body>Batalkan pelunasan ini? Saldo kembali seperti sebelum dibayar.</Body>
                    {errorText}
                    <ConfirmButtons
                      title="Ya, batalkan"
                      cancelTitle="Tidak"
                      onConfirm={() => cancelSettlement(s.id)}
                      onCancel={() => setConfirming(null)}
                      loading={cancel.isPending}
                    />
                  </>
                ) : (
                  <Body muted>Hanya yang mencatat pelunasan ini, pihak yang terlibat, atau pembuat grup yang bisa membatalkannya.</Body>
                ))}
            </View>
          ))}
          <Body muted style={{ fontSize: 13 }}>
            Ketuk pelunasan untuk membatalkannya.
          </Body>
        </Section>
      )}
    </>
  );
}

/** Daftar pengeluaran. Ketuk pengeluaran untuk menghapusnya (konfirmasi di dalam halaman). */
export function ExpensesCard({
  group,
  expenses,
  nameOf,
  myMemberId,
  myUserId,
}: {
  group: Group;
  expenses: SharedExpenseRecord[];
  nameOf: NameOf;
  myMemberId?: string;
  myUserId?: string;
}) {
  const t = useTheme();
  const del = useDeleteSharedExpense();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function toggle(id: string) {
    setConfirming(confirming === id ? null : id);
    setError(null);
  }

  async function remove(expenseId: string) {
    setError(null);
    try {
      await del.mutateAsync({ groupId: group.id, expenseId });
      setConfirming(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menghapus. Periksa koneksi lalu coba lagi.');
    }
  }

  return (
    <Section title="Pengeluaran">
      {expenses.length === 0 && <Body muted>Belum ada pengeluaran. Catat yang pertama dari tombol di atas.</Body>}
      {expenses.map((e) => {
        const mine = e.splits.find((s) => s.member_id === myMemberId)?.share_amount;
        return (
          <View key={e.id} style={{ gap: spacing.sm }}>
            <Tappable
              accessibilityRole="button"
              accessibilityLabel={`${e.title}, ${formatRupiah(e.total_amount)}`}
              accessibilityHint="Ketuk untuk menghapus"
              onPress={() => toggle(e.id)}
              style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}
            >
              <View style={{ flex: 1 }}>
                <Body style={{ fontWeight: '600' }}>{e.title}</Body>
                <Body muted style={{ fontSize: 13 }}>
                  Dibayar oleh {nameOf(e.paid_by)}
                </Body>
                <Body muted style={{ fontSize: 13 }}>
                  {formatDateShort(e.occurred_at)}
                </Body>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Body style={{ fontWeight: '600' }}>{formatRupiah(e.total_amount)}</Body>
                {mine ? (
                  <Body muted style={{ fontSize: 13 }}>
                    Porsi Anda {formatRupiah(mine)}
                  </Body>
                ) : null}
              </View>
            </Tappable>
            {confirming === e.id &&
              (canDeleteExpense(e.created_by, group.owner_id, myUserId) ? (
                <>
                  <Body>Hapus pengeluaran ini? Saldo semua anggota ikut berubah.</Body>
                  {error && <Body style={{ color: t.expense }}>{error}</Body>}
                  <ConfirmButtons
                    title="Ya, hapus"
                    onConfirm={() => remove(e.id)}
                    onCancel={() => setConfirming(null)}
                    loading={del.isPending}
                  />
                </>
              ) : (
                <Body muted>Hanya pencatat pengeluaran ini atau pembuat grup yang bisa menghapusnya.</Body>
              ))}
          </View>
        );
      })}
      {expenses.length > 0 && (
        <Body muted style={{ fontSize: 13 }}>
          Ketuk pengeluaran untuk menghapusnya.
        </Body>
      )}
    </Section>
  );
}

/**
 * Konfirmasi tautkan tamu ke akun. `targets` = akun yang boleh dipilih (claimTargets): satu untuk "Ini saya",
 * beberapa untuk pembuat grup (pilih dengan chip). Kalimatnya menyebut utang/piutang tamu dalam rupiah dan akun tujuan.
 */
export function ClaimGuestPanel({
  groupId,
  guestId,
  targets,
  balances,
  nameOf,
  onDone,
  onCancel,
}: {
  groupId: string;
  guestId: string;
  targets: string[];
  balances: Shares;
  nameOf: NameOf;
  onDone?: () => void;
  onCancel: () => void;
}) {
  const t = useTheme();
  const claim = useClaimGuest();
  const [target, setTarget] = useState<string | null>(targets.length === 1 ? targets[0] : null);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (!target) return;
    setError(null);
    try {
      await claim.mutateAsync({ groupId, guestId, targetId: target });
      onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menautkan tamu. Coba lagi.');
    }
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {targets.length > 1 && (
        <View>
          <Label>Tautkan {nameOf(guestId)} ke akun</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {targets.map((id) => (
              <Chip key={id} label={nameOf(id)} selected={target === id} onPress={() => setTarget(id)} />
            ))}
          </View>
        </View>
      )}
      {target ? (
        <>
          <Body>{claimGuestMessage({ guestId, targetName: nameOf(target), balances, nameOf })}</Body>
          {error && <Body style={{ color: t.expense }}>{error}</Body>}
          <ConfirmButtons title="Ya, tautkan" onConfirm={confirm} onCancel={onCancel} loading={claim.isPending} />
        </>
      ) : (
        <View style={{ marginLeft: -spacing.md }}>
          <Button variant="text" title="Batal" onPress={onCancel} />
        </View>
      )}
    </View>
  );
}

export function MembersCard({
  group,
  members,
  balances,
  nameOf,
  myUserId,
}: {
  group: Group;
  members: GroupMemberRecord[];
  balances: Shares;
  nameOf: NameOf;
  myUserId?: string;
}) {
  const t = useTheme();
  const addGuest = useAddGuest();
  const [guest, setGuest] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Tamu yang sedang ditautkan (satu panel terbuka).
  const [claiming, setClaiming] = useState<string | null>(null);
  const targets = claimTargets(members, group.owner_id, myUserId);
  const isOwner = group.owner_id === myUserId;

  async function add() {
    setError(null);
    try {
      await addGuest.mutateAsync({ groupId: group.id, name: guest });
      setGuest('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menambah tamu. Coba lagi.');
    }
  }

  return (
    <Section title={`${members.length} anggota`}>
      {members.map((m, i) => {
        // Tamu ditandai Pill, jadi nama tanpa akhiran "(tamu)" dari nameOf.
        const name = m.guest_name ?? nameOf(m.id);
        return (
          <View key={m.id} style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <InitialBadge name={name} index={i} size={40} round />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Body style={{ fontWeight: '600' }}>{name}</Body>
                {m.role === 'owner' && (
                  <Body muted style={{ fontSize: 13 }}>
                    Pembuat grup
                  </Body>
                )}
              </View>
              {m.user_id === null && (
                <View>
                  <Pill label="Tamu" />
                </View>
              )}
            </View>
            {m.user_id === null &&
              targets.length > 0 &&
              (claiming === m.id ? (
                <ClaimGuestPanel
                  groupId={group.id}
                  guestId={m.id}
                  targets={targets}
                  balances={balances}
                  nameOf={nameOf}
                  onDone={() => setClaiming(null)}
                  onCancel={() => setClaiming(null)}
                />
              ) : (
                // Sejajar nama: avatar 40 + jarak 12 - padding tombol 12.
                <View style={{ alignSelf: 'flex-start', marginLeft: 40 }}>
                  <Button variant="text" small title={isOwner ? 'Tautkan ke akun' : 'Ini saya'} onPress={() => setClaiming(m.id)} />
                </View>
              ))}
          </View>
        );
      })}
      <Body muted style={{ marginTop: spacing.sm }}>
        Teman yang tidak punya akun bisa ditambahkan sebagai tamu. Setelah ia bergabung, tautkan tamunya ke akunnya.
      </Body>
      <Input value={guest} onChangeText={setGuest} placeholder="Nama tamu" autoCapitalize="words" onSubmitEditing={add} />
      {error && <Body style={{ color: t.expense }}>{error}</Body>}
      <Button variant="ghost" title="Tambah tamu" onPress={add} loading={addGuest.isPending} disabled={!guest.trim()} />
    </Section>
  );
}

export function InviteCard({ group }: { group: Group }) {
  const t = useTheme();
  const [shareError, setShareError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function share() {
    setShareError(null);
    setCopied(false);
    // Expo Go: exp://.../--/group/join/<kode>; build sendiri: kantongin://group/join/<kode>; web: alamat situs.
    const link = Linking.createURL(`group/join/${group.invite_code}`);
    const message = `Gabung grup "${group.name}" di Kantongin.\nKode: ${group.invite_code}\n${link}`;
    try {
      await Share.share({ message });
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return; // pengguna menutup menu bagikan
      // Banyak browser desktop tidak punya menu bagikan: salin ke clipboard sebagai gantinya.
      try {
        await Clipboard.setStringAsync(message);
        setCopied(true);
      } catch {
        setShareError('Tidak bisa membagikan atau menyalin di sini. Salin kode di atas secara manual.');
      }
    }
  }

  return (
    <Section title="Undang teman" color={t.yellow}>
      <Body selectable style={{ color: t.onTile, fontSize: 28, fontWeight: '700', letterSpacing: 1 }}>
        {group.invite_code}
      </Body>
      <Body style={{ color: t.onTileMuted }}>Bagikan kode ini ke teman yang punya akun. Mereka buka Patungan, lalu Gabung dengan kode.</Body>
      {copied && <Body style={{ color: t.onTile, fontWeight: '600' }}>Kode dan tautan disalin.</Body>}
      {shareError && <Body style={{ color: t.onTile, fontWeight: '600' }}>{shareError}</Body>}
      <Button variant="ghost" title="Bagikan" onPress={share} />
    </Section>
  );
}
