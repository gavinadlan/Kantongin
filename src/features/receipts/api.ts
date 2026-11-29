import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { supabase } from '@/lib/supabase';
import { fromDb } from '@/lib/money';
import type { Receipt, ReceiptItem, ReceiptStatus } from '@/types/database';
import {
  isDuplicateInsert,
  receiptDraftExtras,
  receiptDraftUpdate,
  receiptTransaction,
  scanErrorMessage,
  type ReceiptForm,
} from './logic';
import { preparePhoto } from './prepare';

export interface ScannedReceipt {
  id: string;
  status: ReceiptStatus;
  merchant: string | null;
  date: string | null;
  tax: number;
  serviceCharge: number;
  discount: number;
  rounding: number;
  total: number;
  categoryId: string | null;
  walletId: string | null;
  items: { id: string; name: string; total_price: number }[];
  imagePath: string;
  raw: Receipt['raw_result'];
  /** URL bertanda tangan, berlaku 10 menit. */
  imageUrl: string | null;
}

/** Foto -> unggah -> baris receipts `processing` -> Edge Function scan-receipt. Mengembalikan receipt_id. */
export function useScanReceipt() {
  const qc = useQueryClient();
  return useMutation({
    // Scan yang gagal tetap meninggalkan struk; tampilkan di daftar "Struk belum disimpan".
    onSettled: () => qc.invalidateQueries({ queryKey: ['receipts', 'open'] }),
    mutationFn: async (photo: { uri: string; width: number }): Promise<string> => {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
      if (!userId) throw new Error('Sesi Anda berakhir. Masuk lagi, lalu scan ulang.');

      let body: ArrayBuffer;
      try {
        body = await (await fetch(await preparePhoto(photo.uri, photo.width))).arrayBuffer();
      } catch {
        throw new Error('Foto tidak bisa dibuka. Coba foto ulang atau pilih gambar lain.');
      }

      const id = Crypto.randomUUID();
      const path = `${userId}/${id}.jpg`;
      const upload = await supabase.storage.from('receipts').upload(path, body, { contentType: 'image/jpeg' });
      if (upload.error) throw new Error('Foto gagal diunggah. Periksa koneksi internet, lalu coba lagi.');

      const insert = await supabase.from('receipts').insert({ id, user_id: userId, image_path: path, status: 'processing' });
      if (insert.error) throw new Error('Struk gagal disimpan. Periksa koneksi internet, lalu coba lagi.');

      const { error } = await supabase.functions.invoke('scan-receipt', { body: { receipt_id: id } });
      // FunctionsHttpError membawa Response di `context`; galat jaringan tidak punya status.
      const status = error ? ((error as { context?: Response }).context?.status ?? null) : 200;
      const message = scanErrorMessage(status);
      if (message) throw new Error(message);
      return id;
    },
  });
}

export function useReceipt(id: string | undefined) {
  return useQuery({
    queryKey: ['receipt', id],
    enabled: !!id,
    // Buang dari cache saat layar ditutup, agar membuka lagi selalu memuat isian terakhir yang tersimpan.
    gcTime: 0,
    // URL foto berlaku 10 menit; muat ulang sebelum kedaluwarsa.
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<ScannedReceipt> => {
      const { data, error } = await supabase.from('receipts').select('*').eq('id', id!).single();
      if (error) throw error;
      const r = data as Receipt;
      const { data: rows, error: itemsError } = await supabase
        .from('receipt_items')
        .select('*')
        .eq('receipt_id', r.id)
        .order('sort_order');
      if (itemsError) throw itemsError;
      const items = rows as ReceiptItem[];
      const signed = await supabase.storage.from('receipts').createSignedUrl(r.image_path, 600);
      return {
        id: r.id,
        status: r.status,
        merchant: r.merchant,
        date: r.receipt_date,
        tax: fromDb(r.tax),
        serviceCharge: fromDb(r.service_charge),
        discount: fromDb(r.discount),
        ...receiptDraftExtras(r.raw_result, items.find((i) => i.category_id)?.category_id ?? null),
        total: fromDb(r.total),
        items: items.map((i) => ({ id: i.id, name: i.name, total_price: fromDb(i.total_price) })),
        imageUrl: signed.data?.signedUrl ?? null,
        imagePath: r.image_path,
        raw: r.raw_result,
      };
    },
  });
}

export interface OpenReceipt {
  id: string;
  status: ReceiptStatus;
  merchant: string | null;
  total: number;
  createdAt: string;
}

/** Struk yang belum jadi transaksi (gagal dibaca, ditinggalkan, atau belum selesai dibaca), terbaru dulu. */
export function useOpenReceipts() {
  return useQuery({
    queryKey: ['receipts', 'open'],
    queryFn: async (): Promise<OpenReceipt[]> => {
      const { data, error } = await supabase
        .from('receipts')
        .select('id, status, merchant, total, created_at')
        .neq('status', 'confirmed')
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data as Receipt[]).map((r) => ({
        id: r.id,
        status: r.status,
        merchant: r.merchant,
        total: fromDb(r.total),
        createdAt: r.created_at,
      }));
    },
  });
}

/**
 * Simpan isian layar periksa ke receipts dan receipt_items (RLS: hanya struk milik sendiri).
 * Item: upsert berdasarkan id, lalu hapus yang tidak ada lagi di form. Aman diulang.
 */
export async function saveReceiptDraft(id: string, form: ReceiptForm, raw: Receipt['raw_result']): Promise<void> {
  const { receipt, items } = receiptDraftUpdate(form, raw);
  const failed = new Error('Perubahan belum tersimpan. Periksa koneksi internet.');
  const update = await supabase.from('receipts').update(receipt).eq('id', id);
  if (update.error) throw failed;
  if (items.length) {
    const upsert = await supabase.from('receipt_items').upsert(items.map((i) => ({ ...i, receipt_id: id })));
    if (upsert.error) throw failed;
  }
  let stale = supabase.from('receipt_items').delete().eq('receipt_id', id);
  if (items.length) stale = stale.not('id', 'in', `(${items.map((i) => i.id).join(',')})`);
  if ((await stale).error) throw failed;
}

/**
 * Struk -> SATU transaksi pengeluaran, lalu status 'confirmed'. Tidak pernah dipanggil otomatis, hanya dari tombol.
 * Idempoten: client_id yang sama ditolak database (dianggap sudah tersimpan), dan struk yang sudah punya transaksi
 * tidak dibuatkan lagi (mis. status gagal diubah lalu layar dibuka ulang dengan client_id baru).
 */
export function useConfirmReceipt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, form, raw, clientId }: { id: string; form: ReceiptForm; raw: Receipt['raw_result']; clientId: string }) => {
      const payload = receiptTransaction(form, id, clientId);
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
      if (!userId) throw new Error('Sesi Anda berakhir. Masuk lagi, lalu buka struk ini dari Beranda.');
      await saveReceiptDraft(id, form, raw);

      const failed = new Error('Transaksi gagal disimpan. Periksa koneksi internet, lalu coba lagi.');
      const existing = await supabase.from('transactions').select('id').eq('receipt_id', id).is('deleted_at', null).limit(1);
      if (existing.error) throw failed;
      if (!existing.data.length) {
        const { error } = await supabase.from('transactions').insert({ ...payload, user_id: userId });
        if (error && !isDuplicateInsert(error)) throw failed;
      }
      const { error } = await supabase.from('receipts').update({ status: 'confirmed', error_message: null }).eq('id', id);
      if (error) throw failed;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['wallets'] });
      qc.invalidateQueries({ queryKey: ['receipts'] });
    },
  });
}

/** Hapus struk yang belum jadi transaksi: foto di Storage dulu, lalu barisnya (item ikut terhapus). */
export function useDeleteReceipt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, imagePath }: { id: string; imagePath: string }) => {
      const photo = await supabase.storage.from('receipts').remove([imagePath]);
      if (photo.error) throw new Error('Foto struk gagal dihapus. Periksa koneksi internet, lalu coba lagi.');
      const { data, error } = await supabase.from('receipts').delete().eq('id', id).neq('status', 'confirmed').select('id');
      if (error) throw new Error('Struk gagal dihapus. Periksa koneksi internet, lalu coba lagi.');
      if (!data.length) throw new Error('Struk ini sudah tidak ada atau sudah disimpan sebagai transaksi. Muat ulang Beranda.');
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['receipts'] }),
  });
}
