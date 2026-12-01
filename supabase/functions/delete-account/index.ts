// Hapus akun pemanggil: foto struk di Storage, semua data (delete_user_data, migrasi 0008), lalu akun auth.
// Kunci service role hanya dipakai di sini, tidak pernah di aplikasi. Setiap langkah aman diulang bila langkah
// berikutnya gagal, jadi pengguna cukup menekan tombol lagi.
import { createClient } from '@supabase/supabase-js';
import { json, preflight } from '../_shared/cors.ts';
import { apiKey } from '../_shared/keys.ts';

function must(error: { message?: string } | null, step: string) {
  if (error) throw new Error(`${step} gagal`);
}

async function handle(req: Request): Promise<Response> {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'unauthorized' }, 401);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, apiKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Pengguna diambil dari token, bukan dari isi permintaan: hanya bisa menghapus akun sendiri.
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return json({ error: 'unauthorized' }, 401);
  const userId = data.user.id;

  // Penjaga kedua selain layar konfirmasi: panggilan tanpa kata konfirmasi ditolak.
  const body = await req.json().catch(() => null);
  if (body?.confirm !== 'HAPUS') return json({ error: 'not_confirmed' }, 400);

  // Foto struk: {user_id}/{receipt_id}.jpg (0005). Hapus per 1000 sampai folder kosong.
  // ponytail: hanya berkas langsung di folder pengguna; tambahkan penelusuran subfolder bila struktur path berubah.
  const bucket = admin.storage.from('receipts');
  for (;;) {
    const { data: files, error: listError } = await bucket.list(userId, { limit: 1000 });
    must(listError, 'daftar foto');
    const paths = (files ?? []).filter((f) => f.id).map((f) => `${userId}/${f.name}`);
    if (paths.length === 0) break;
    const { error: removeError } = await bucket.remove(paths);
    must(removeError, 'hapus foto');
  }

  const { error: dataError } = await admin.rpc('delete_user_data', { p_user: userId });
  must(dataError, 'hapus data');

  const { error: authError } = await admin.auth.admin.deleteUser(userId);
  must(authError, 'hapus akun');

  return json({ ok: true });
}

Deno.serve(async (req) => {
  try {
    return await handle(req);
  } catch (e) {
    console.error('delete-account', e instanceof Error ? e.message : 'error');
    return json({ error: 'server_error' }, 500);
  }
});
