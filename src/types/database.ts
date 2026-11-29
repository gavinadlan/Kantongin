/**
 * Tipe tulisan tangan untuk tabel yang dipakai di kerangka ini.
 * Setelah proyek Supabase dibuat, Anda bisa menggantinya dengan tipe hasil generate:
 *   npx supabase gen types typescript --project-id <ID> > src/types/supabase.generated.ts
 * NUMERIC dari PostgREST bisa datang sebagai number atau string; selalu lewatkan ke fromDb().
 */

export type WalletType = 'cash' | 'bank' | 'ewallet' | 'other';
export type CategoryType = 'income' | 'expense';
export type TxnType = 'income' | 'expense' | 'transfer';

export interface Wallet {
  id: string;
  user_id: string;
  name: string;
  type: WalletType;
  initial_balance: number | string;
  is_archived: boolean;
}

export interface WalletBalance {
  wallet_id: string;
  user_id: string;
  name: string;
  balance: number | string;
}

export interface Category {
  id: string;
  user_id: string | null;
  name: string;
  type: CategoryType;
  icon: string | null;
  color: string | null;
}

export interface Transaction {
  id: string;
  user_id: string;
  wallet_id: string;
  type: TxnType;
  amount: number | string;
  category_id: string | null;
  transfer_wallet_id: string | null;
  merchant: string | null;
  note: string | null;
  occurred_at: string;
  client_id: string | null;
  deleted_at: string | null;
}

export type NewTransaction = Pick<
  Transaction,
  'wallet_id' | 'type' | 'category_id' | 'merchant' | 'note' | 'occurred_at'
> & { amount: number; transfer_wallet_id?: string | null };

/** Baris tabel `budgets`. `month` selalu tanggal 1 ("YYYY-MM-01"). */
export interface Budget {
  id: string;
  user_id: string;
  category_id: string;
  month: string;
  amount: number | string;
}

export type MemberRole = 'owner' | 'member';
export type SplitMethod = 'equal' | 'percent' | 'exact' | 'by_item';

export interface Group {
  id: string;
  name: string;
  owner_id: string;
  invite_code: string;
  created_at: string;
}

/** Anggota grup: akun (`user_id`) atau tamu (`guest_name`), salah satu saja. */
export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string | null;
  guest_name: string | null;
  role: MemberRole;
  joined_at: string;
}

export interface SharedExpense {
  id: string;
  group_id: string;
  paid_by: string;
  created_by: string | null;
  title: string;
  total_amount: number | string;
  tax: number | string;
  service_charge: number | string;
  discount: number | string;
  method: SplitMethod;
  receipt_id: string | null;
  occurred_at: string;
  deleted_at: string | null;
  client_id: string | null; // 0006
}

export interface ExpenseSplit {
  id: string;
  shared_expense_id: string;
  member_id: string;
  share_amount: number | string;
  percent: number | string | null;
}

export interface Settlement {
  id: string;
  group_id: string;
  from_member: string;
  to_member: string;
  amount: number | string;
  note: string | null;
  settled_at: string;
  created_by: string | null; // diisi otomatis dari sesi (0004); null untuk pelunasan lama
  deleted_at: string | null;
  client_id: string | null; // 0006
}

export type ReceiptStatus = 'processing' | 'needs_review' | 'confirmed' | 'failed';

export interface Receipt {
  id: string;
  user_id: string;
  image_path: string;
  status: ReceiptStatus;
  merchant: string | null;
  receipt_date: string | null;
  subtotal: number | string | null;
  tax: number | string;
  service_charge: number | string;
  discount: number | string;
  total: number | string | null;
  /**
   * Hasil model yang sudah divalidasi Edge Function (termasuk `rounding` dan `suggested_category`), plus `draft`:
   * isian layar periksa yang tidak punya kolom (pembulatan, kategori, dompet; lihat ReceiptDraftExtras), dan `timing`.
   */
  raw_result: {
    rounding?: number | null;
    suggested_category?: string | null;
    draft?: { rounding: number; category_id: string | null; wallet_id: string | null };
    /** Durasi scan di Edge Function (ms), untuk evaluasi B8. */
    timing?: { function_ms: number };
  } | null;
  error_message: string | null;
  created_at: string;
}

export interface ReceiptItem {
  id: string;
  receipt_id: string;
  name: string;
  quantity: number | string;
  unit_price: number | string;
  total_price: number | string;
  category_id: string | null;
  sort_order: number;
}
