import { useMutation, useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { supabase } from '@/lib/supabase';
import { fromDb } from '@/lib/money';
import type { Receipt, ReceiptItem, ReceiptStatus } from '@/types/database';
import { scanErrorMessage } from './logic';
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
  items: { name: string; total_price: number }[];
  /** URL bertanda tangan, berlaku 10 menit. */
  imageUrl: string | null;
}

/** Foto -> unggah -> baris receipts `processing` -> Edge Function scan-receipt. Mengembalikan receipt_id. */
export function useScanReceipt() {
  return useMutation({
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
        rounding: fromDb(r.raw_result?.rounding),
        total: fromDb(r.total),
        categoryId: items.find((i) => i.category_id)?.category_id ?? null,
        items: items.map((i) => ({ name: i.name, total_price: fromDb(i.total_price) })),
        imageUrl: signed.data?.signedUrl ?? null,
      };
    },
  });
}
