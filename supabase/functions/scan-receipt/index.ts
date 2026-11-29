// Foto struk -> data struk yang menunggu konfirmasi pengguna (status needs_review). Tidak pernah membuat transaksi.
import { createClient } from '@supabase/supabase-js';
import { encodeBase64 } from '@std/encoding/base64';
import { extractReceipt } from '../_shared/ai.ts';
import { json, preflight } from '../_shared/cors.ts';
import { buildPrompt, matchCategory, parseLimit, receiptJsonSchema } from '../_shared/receipt.ts';
import { handleScan } from '../_shared/scan.ts';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Kunci API baru berupa kamus JSON; proyek lama hanya punya satu kunci. */
function apiKey(dictionary: string, legacy: string): string {
  const keys = Deno.env.get(dictionary);
  const key = (keys && JSON.parse(keys).default) || Deno.env.get(legacy);
  if (!key) throw new Error(`${dictionary} kosong`);
  return key;
}

function must(error: { code?: string } | null, step: string) {
  if (error) throw new Error(`${step} gagal ${error.code ?? ''}`.trim());
}

async function handle(req: Request): Promise<Response> {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const authorization = req.headers.get('Authorization') ?? '';
  const token = authorization.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'unauthorized' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  const publishable = apiKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
  const auth = { persistSession: false, autoRefreshToken: false };
  // Semua data dibaca dan ditulis sebagai pengguna (RLS); kunci admin hanya untuk fungsi kuota.
  const db = createClient(url, publishable, {
    auth,
    global: { headers: { Authorization: authorization } },
  });
  const admin = createClient(url, apiKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth });

  const { data: userData, error: userError } = await db.auth.getUser(token);
  if (userError || !userData.user) return json({ error: 'unauthorized' }, 401);
  const userId = userData.user.id;

  const body = await req.json().catch(() => null);
  const id = body?.receipt_id;
  if (typeof id !== 'string' || !UUID.test(id)) return json({ error: 'invalid_receipt_id' }, 400);

  const started = Date.now();
  const limit = parseLimit(Deno.env.get('SCAN_DAILY_LIMIT'));
  let imagePath = '';
  let categories: { id: string; name: string }[] = [];

  const result = await handleScan({
    limit,
    async getStatus() {
      const { data, error } = await db
        .from('receipts')
        .select('status, image_path')
        .eq('id', id)
        .eq('user_id', userId)
        .maybeSingle();
      must(error, 'baca struk');
      imagePath = data?.image_path ?? '';
      return data?.status ?? null;
    },
    async consume() {
      const { data, error } = await admin.rpc('consume_scan', { p_user: userId, p_limit: limit });
      must(error, 'kuota');
      return data;
    },
    async refund() {
      const { error } = await admin.rpc('refund_scan', { p_user: userId });
      if (error) console.error('scan-receipt', id, 'refund gagal', error.code);
    },
    async extract() {
      // Panggil Storage langsung dengan header yang sama seperti uji manual (apikey + token pengguna, RLS Storage
      // tetap berlaku). Lewat db.storage.download() unduhan gagal walau pengguna berhak atas fotonya.
      const path = imagePath.split('/').map(encodeURIComponent).join('/');
      const res = await fetch(`${url}/storage/v1/object/authenticated/receipts/${path}`, {
        headers: { apikey: publishable, Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`unduh foto gagal ${res.status}`);
      const image = await res.blob();
      const { data: rows, error: categoryError } = await db
        .from('categories')
        .select('id, name')
        .eq('type', 'expense')
        .is('deleted_at', null)
        .limit(100);
      must(categoryError, 'baca kategori');
      categories = rows ?? [];
      return extractReceipt(
        encodeBase64(await image.arrayBuffer()),
        image.type || 'image/jpeg',
        buildPrompt(categories.map((c) => c.name)),
        receiptJsonSchema,
      );
    },
    async claim(r) {
      const { data, error } = await db
        .from('receipts')
        .update({
          status: 'needs_review',
          merchant: r.merchant,
          receipt_date: r.date,
          subtotal: r.subtotal,
          tax: r.tax ?? 0,
          service_charge: r.service_charge ?? 0,
          discount: r.discount ?? 0,
          total: r.total,
          // Durasi untuk evaluasi B8 (docs/scan-eval.md): dari setelah validasi permintaan sampai hasil siap disimpan.
          raw_result: { ...r, timing: { function_ms: Date.now() - started } },
          error_message: null,
        })
        .eq('id', id)
        .eq('user_id', userId)
        .eq('status', 'processing')
        .select('id');
      must(error, 'simpan struk');
      return (data ?? []).length > 0;
    },
    async saveItems(r) {
      const { error: deleteError } = await db.from('receipt_items').delete().eq('receipt_id', id);
      must(deleteError, 'kosongkan item');
      if (r.items.length === 0) return;
      const category_id = matchCategory(r.suggested_category, categories);
      const { error } = await db
        .from('receipt_items')
        .insert(r.items.map((item, sort_order) => ({ ...item, receipt_id: id, category_id, sort_order })));
      must(error, 'simpan item');
    },
    async markFailed(from, message) {
      const { error } = await db
        .from('receipts')
        .update({ status: 'failed', error_message: message })
        .eq('id', id)
        .eq('user_id', userId)
        .eq('status', from);
      if (error) console.error('scan-receipt', id, 'tandai gagal tidak tersimpan', error.code);
    },
    logError: (message) => console.error('scan-receipt', id, message),
  });

  console.log('scan-receipt', id, result.status, `${Date.now() - started}ms`);
  return json({ receipt_id: id, ...result.body }, result.status);
}

Deno.serve(async (req) => {
  try {
    return await handle(req);
  } catch (e) {
    console.error('scan-receipt', e instanceof Error ? e.message : 'error');
    return json({ error: 'server_error' }, 500);
  }
});
