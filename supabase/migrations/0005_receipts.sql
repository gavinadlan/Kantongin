-- =====================================================================
-- 0005 Scan struk: bucket foto struk dan kuota scan harian. Aman dijalankan ulang.
-- =====================================================================

-- Bucket privat "receipts": maks. 5 MB, hanya JPEG/PNG/WebP. Path file: {user_id}/{receipt_id}.jpg
-- Bila bucket sudah ada (mis. dibuat manual), pengaturannya disamakan, termasuk dibuat privat.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Pengguna hanya bisa membaca, menulis, dan menghapus file di folder miliknya sendiri.
drop policy if exists "own receipt files" on storage.objects;
create policy "own receipt files" on storage.objects for all to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

-- Kuota scan harian, atomik; hari dihitung menurut Asia/Jakarta. Mengembalikan jumlah scan hari ini,
-- atau null bila batas tercapai (p_limit 0 = scan dimatikan). Hanya untuk Edge Function (service role),
-- jadi pengguna tidak bisa memalsukan kuotanya.
create or replace function public.consume_scan(p_user uuid, p_limit int) returns int
language sql security definer set search_path = public as $$
  insert into ai_usage (user_id, day, scan_count)
  select p_user, (now() at time zone 'Asia/Jakarta')::date, 1
  where p_limit > 0
  on conflict (user_id, day) do update set scan_count = ai_usage.scan_count + 1
    where ai_usage.scan_count < p_limit
  returning scan_count;
$$;

-- Kembalikan satu kuota bila scan gagal.
create or replace function public.refund_scan(p_user uuid) returns void
language sql security definer set search_path = public as $$
  update ai_usage set scan_count = greatest(scan_count - 1, 0)
  where user_id = p_user and day = (now() at time zone 'Asia/Jakarta')::date;
$$;

revoke all on function public.consume_scan(uuid, int) from public, anon, authenticated;
revoke all on function public.refund_scan(uuid) from public, anon, authenticated;
grant execute on function public.consume_scan(uuid, int) to service_role;
grant execute on function public.refund_scan(uuid) to service_role;
