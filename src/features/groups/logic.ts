/**
 * Logika murni patungan di luar split.ts: form pengeluaran bersama -> argumen rpc
 * `create_shared_expense`, tampilan anggota/saldo, dan pesan error. Tanpa Supabase/React.
 */
import { simplifyDebts, splitByItems, splitEqual, splitExact, splitPercent, type Shares, type Transfer } from './split';
import { formatRupiah, parseRupiah } from '@/lib/money';
import type { Theme } from '@/constants/theme';
import type { SplitMethod } from '@/types/database';

export interface ExpenseItemInput {
  name: string;
  price: number;
  assignees: Array<{ memberId: string; weight?: number }>;
}

export type SplitInput =
  | { method: 'equal'; total: number; memberIds: string[] }
  | { method: 'percent'; total: number; percents: Shares }
  | { method: 'exact'; total: number; amounts: Shares }
  | { method: 'by_item'; items: ExpenseItemInput[]; tax?: number; service?: number; discount?: number };

export type SharedExpenseInput = SplitInput & {
  groupId: string;
  paidBy: string; // id group_members
  title: string;
  occurredAt?: string;
  receiptId?: string | null;
  /** Dibuat saat form dibuka; kirim ulang dengan id sama tidak menggandakan pengeluaran (0006). */
  clientId?: string;
};

export interface SharedExpenseArgs {
  p_group_id: string;
  p_paid_by: string;
  p_title: string;
  p_total: number;
  p_tax: number;
  p_service: number;
  p_discount: number;
  p_method: SplitMethod;
  p_occurred_at: string;
  p_receipt_id: string | null;
  p_items: Array<{ name: string; price: number; assignees: Array<{ member_id: string; weight: number }> }>;
  p_splits: Array<{ member_id: string; share_amount: number; percent: number | null }>;
  p_client_id: string | null;
}

/**
 * Porsi tiap anggota dengan split.ts; dipakai juga untuk pratinjau di form.
 * `total` = yang dibayar pembayar (per item: subtotal + pajak + service - diskon).
 * Melempar Error berpesan jelas bila input tidak valid.
 */
export function computeSplit(input: SplitInput, payerId?: string): { total: number; shares: Shares } {
  switch (input.method) {
    case 'equal':
      if (input.memberIds.length === 0) throw new Error('Pilih minimal satu peserta.');
      return { total: input.total, shares: splitEqual(input.total, input.memberIds, payerId) };
    case 'percent':
      if (Object.keys(input.percents).length === 0) throw new Error('Pilih minimal satu peserta.');
      return { total: input.total, shares: splitPercent(input.total, input.percents, payerId) };
    case 'exact':
      if (Object.keys(input.amounts).length === 0) throw new Error('Pilih minimal satu peserta.');
      return { total: input.total, shares: splitExact(input.total, input.amounts) };
    case 'by_item': {
      if (input.items.length === 0) throw new Error('Tambahkan minimal satu item.');
      input.items.forEach((it, i) => {
        const name = it.name.trim();
        if (!name) throw new Error(`Isi nama item ke-${i + 1}.`);
        if (it.price <= 0) throw new Error(`Isi harga "${name}".`);
        if (it.assignees.length === 0) throw new Error(`Pilih siapa yang menanggung "${name}".`);
      });
      const r = splitByItems({
        items: input.items,
        tax: input.tax,
        serviceCharge: input.service,
        discount: input.discount,
        payerId,
      });
      return { total: r.grandTotal, shares: r.shares };
    }
  }
}

/** Hitung porsi lalu bentuk argumen rpc `create_shared_expense`. */
export function buildSharedExpenseArgs(input: SharedExpenseInput, now = new Date()): SharedExpenseArgs {
  const title = input.title.trim();
  if (!title) throw new Error('Isi judul pengeluaran.');
  const { total, shares } = computeSplit(input, input.paidBy);
  if (!Number.isInteger(total) || total <= 0) throw new Error('Jumlah harus lebih dari 0.');
  const byItem = input.method === 'by_item' ? input : null;
  const percents: Shares = input.method === 'percent' ? input.percents : {};

  return {
    p_group_id: input.groupId,
    p_paid_by: input.paidBy,
    p_title: title,
    p_total: total,
    p_tax: byItem?.tax ?? 0,
    p_service: byItem?.service ?? 0,
    p_discount: byItem?.discount ?? 0,
    p_method: input.method,
    p_occurred_at: input.occurredAt ?? now.toISOString(),
    p_receipt_id: input.receiptId ?? null,
    p_items: (byItem?.items ?? []).map((it) => ({
      name: it.name.trim(),
      price: it.price,
      assignees: it.assignees.map((a) => ({ member_id: a.memberId, weight: a.weight ?? 1 })),
    })),
    // Porsi 0 tidak disimpan; jumlah tetap sama dengan total.
    p_splits: Object.entries(shares)
      .filter(([, v]) => v > 0)
      .map(([id, v]) => ({ member_id: id, share_amount: v, percent: percents[id] ?? null })),
    p_client_id: input.clientId ?? null,
  };
}

/** "33,5" atau "33.5" -> 33.5; "" -> 0. */
export function parsePercent(text: string): number {
  const n = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) throw new Error('Persen harus berupa angka, mis. 33,5.');
  return n;
}

/** Isi form rata/persen/nominal (teks per peserta) -> input pembagian untuk peserta terpilih. */
export function splitInputFromForm(f: {
  method: 'equal' | 'percent' | 'exact';
  total: number;
  memberIds: string[];
  percentText: Record<string, string>;
  amountText: Record<string, string>;
}): SplitInput {
  const pick = (parse: (s: string) => number, text: Record<string, string>): Shares =>
    Object.fromEntries(f.memberIds.map((id) => [id, parse(text[id] ?? '')]));
  if (f.method === 'percent') return { method: 'percent', total: f.total, percents: pick(parsePercent, f.percentText) };
  if (f.method === 'exact') return { method: 'exact', total: f.total, amounts: pick(parseRupiah, f.amountText) };
  return { method: 'equal', total: f.total, memberIds: f.memberIds };
}

/** Satu baris di form per item: harga dalam teks rupiah, penanggung = id anggota yang dipilih. */
export interface ItemForm {
  name: string;
  priceText: string;
  memberIds: string[];
}

/** Isi form per item -> input pembagian. Harga, pajak, service, dan diskon dalam teks rupiah. */
export function byItemInputFromForm(f: {
  items: ItemForm[];
  taxText: string;
  serviceText: string;
  discountText: string;
}): SplitInput {
  return {
    method: 'by_item',
    items: f.items.map((it) => ({
      name: it.name,
      price: parseRupiah(it.priceText),
      assignees: it.memberIds.map((memberId) => ({ memberId })),
    })),
    tax: parseRupiah(f.taxText),
    service: parseRupiah(f.serviceText),
    discount: parseRupiah(f.discountText),
  };
}

/** Nama tampilan anggota. `name` dari rpc group_member_names (null bila akun tanpa nama). */
export function memberLabel(
  m: { user_id: string | null; guest_name: string | null; name: string | null },
  myUserId?: string,
): string {
  if (myUserId && m.user_id === myUserId) return 'Anda';
  if (m.guest_name) return `${m.guest_name} (tamu)`;
  return m.name ?? 'Anggota';
}

/** Saran pelunasan. null bila jumlah saldo bukan 0: data tidak seimbang, jangan menebak. */
export function debtPlan(balances: Shares): Transfer[] | null {
  const sum = Object.values(balances).reduce((a, b) => a + b, 0);
  return sum === 0 ? simplifyDebts(balances) : null;
}

/**
 * Hanya pihak yang terlibat yang boleh menandai transfer lunas.
 * Transfer antar-tamu boleh ditandai anggota mana pun, karena tamu tidak punya akun.
 */
export function canMarkSettled(t: Transfer, myMemberId: string | undefined, guestIds: ReadonlySet<string>): boolean {
  if (!myMemberId) return false;
  return t.from === myMemberId || t.to === myMemberId || (guestIds.has(t.from) && guestIds.has(t.to));
}

/**
 * Pengeluaran hanya boleh dihapus pembuatnya atau pemilik grup.
 * Aturan yang sama dikunci di database oleh kebijakan RLS 0004.
 */
export function canDeleteExpense(createdBy: string | null, ownerId: string, myUserId: string | undefined): boolean {
  return !!myUserId && (createdBy === myUserId || ownerId === myUserId);
}

/** Membatalkan pelunasan: pencatatnya, pihak yang terlibat, atau pembuat grup (sama dengan kebijakan RLS 0004). */
export function canCancelSettlement(
  s: { from_member: string; to_member: string; created_by: string | null },
  ownerId: string,
  myUserId: string | undefined,
  myMemberId: string | undefined,
): boolean {
  if (!myUserId) return false;
  const involved = !!myMemberId && (s.from_member === myMemberId || s.to_member === myMemberId);
  return s.created_by === myUserId || ownerId === myUserId || involved;
}

/**
 * Akun tujuan yang boleh dipilih untuk menautkan tamu (sama dengan claim_guest, 0007): pembuat grup boleh ke akun
 * mana pun di grup; anggota biasa hanya ke akunnya sendiri ("Ini saya"). Mengembalikan id anggota (akun).
 */
export function claimTargets(
  members: Array<{ id: string; user_id: string | null }>,
  ownerId: string,
  myUserId: string | undefined,
): string[] {
  if (!myUserId) return [];
  const accounts = members.filter((m) => m.user_id !== null);
  if (ownerId === myUserId) return accounts.map((m) => m.id);
  return accounts.filter((m) => m.user_id === myUserId).map((m) => m.id);
}

/**
 * Kalimat konfirmasi tautkan tamu: utang/piutang tamu saat ini (dari saran pelunasan, atau saldo bersih bila tidak ada
 * saran), akun tujuannya, dan bahwa tindakan ini tidak bisa dibatalkan.
 * Contoh: "fauzan (tamu) membayar Anda Rp60.000 akan pindah ke akun fauzan. Tindakan ini tidak bisa dibatalkan."
 */
export function claimGuestMessage(p: {
  guestId: string;
  targetName: string;
  balances: Shares;
  nameOf: (memberId: string) => string;
}): string {
  const guest = p.nameOf(p.guestId);
  const transfers = (debtPlan(p.balances) ?? []).filter((t) => t.from === p.guestId || t.to === p.guestId);
  const balance = p.balances[p.guestId] ?? 0;
  const what =
    transfers.length > 0
      ? transfers.map((t) => `${p.nameOf(t.from)} membayar ${p.nameOf(t.to)} ${formatRupiah(t.amount)}`).join(', ')
      : balance !== 0
        ? `Saldo ${guest} (${balanceText(balance)})`
        : `Semua catatan ${guest}`;
  return `${what} akan pindah ke akun ${p.targetName}. Tindakan ini tidak bisa dibatalkan.`;
}

export function balanceText(amount: number): string {
  if (amount > 0) return `akan menerima ${formatRupiah(amount)}`;
  if (amount < 0) return `harus membayar ${formatRupiah(-amount)}`;
  return 'lunas';
}

/** Pil saldo Anda di daftar grup. `dot` dan `color` adalah nama token tema (`color` kosong = latar bawaan Pill). */
export function balancePill(amount: number): { label: string; dot: keyof Theme; color?: keyof Theme } {
  if (amount > 0) return { label: `Anda menerima ${formatRupiah(amount)}`, dot: 'income' };
  if (amount < 0) return { label: `Anda membayar ${formatRupiah(-amount)}`, dot: 'expense', color: 'peach' };
  return { label: 'Lunas', dot: 'aqua' };
}

const RPC_MESSAGES: Record<string, string> = {
  not_authenticated: 'Sesi berakhir. Silakan masuk lagi.',
  invalid_name: 'Isi nama grup.',
  invalid_code: 'Kode tidak ditemukan. Periksa lagi kodenya.',
  not_member: 'Anda bukan anggota grup ini.',
  not_allowed: 'Hanya pembuat grup atau pemilik akun tujuan yang bisa menautkan tamu.',
  invalid_title: 'Isi judul pengeluaran.',
  invalid_total: 'Jumlah harus lebih dari 0.',
  invalid_splits: 'Pilih minimal satu peserta.',
  invalid_payer: 'Pembayar harus anggota grup ini.',
  invalid_member: 'Ada peserta yang bukan anggota grup ini. Muat ulang lalu coba lagi.',
  split_mismatch: 'Jumlah porsi tidak sama dengan total. Periksa lagi pembagiannya.',
  invalid_items: 'Tambahkan minimal satu item.',
  item_unassigned: 'Setiap item harus punya penanggung.',
  items_mismatch: 'Total item, pajak, service, dan diskon tidak sama dengan jumlah tagihan.',
  invalid_amount: 'Jumlah harus angka bulat rupiah dan tidak boleh minus.',
  invalid_price: 'Setiap item harus punya harga lebih dari 0.',
  invalid_weight: 'Bobot penanggung item harus lebih dari 0.',
  duplicate_member: 'Ada peserta yang tercatat dua kali. Muat ulang lalu coba lagi.',
  invalid_receipt: 'Struk tidak ditemukan. Scan ulang lalu coba lagi.',
  invalid_client_id: 'Permintaan tidak valid. Tutup formulir lalu coba lagi.',
  not_involved: 'Hanya yang membayar atau yang menerima yang bisa menandai lunas.',
  already_settled: 'Pelunasan ini sudah dicatat. Saldo dimuat ulang.',
};

export const OFFLINE_MESSAGE = 'Tidak ada koneksi. Periksa internet Anda lalu coba lagi.';

// Pesan fetch gagal dari tiap mesin (supabase-js meneruskannya, mis. "TypeError: Failed to fetch"):
// Chrome "Failed to fetch", React Native "Network request failed", Safari "Load failed", Firefox "NetworkError ...".
const NETWORK_ERROR = /failed to fetch|network request failed|load failed|networkerror|aborterror/i;

/**
 * Ubah error menjadi pesan untuk pengguna. Error jaringan (termasuk permintaan yang dibatalkan) jadi OFFLINE_MESSAGE;
 * kode pendek dari fungsi SQL dipetakan; error database lain (punya `code`) diganti `fallback` agar tidak menampilkan
 * teks teknis; error dari split.ts / validasi form sudah berbahasa Indonesia dan diteruskan apa adanya.
 */
export function groupErrorMessage(error: unknown, fallback = 'Terjadi kesalahan. Periksa koneksi lalu coba lagi.'): string {
  const e = error as { message?: string; code?: string; name?: string } | null;
  const msg = e?.message;
  if (e?.name === 'AbortError' || (msg && NETWORK_ERROR.test(msg))) return OFFLINE_MESSAGE;
  if (!msg) return fallback;
  if (RPC_MESSAGES[msg]) return RPC_MESSAGES[msg];
  return e?.code ? fallback : msg;
}
