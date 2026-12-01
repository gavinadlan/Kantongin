-- =====================================================================
-- 0008 Hapus akun (R2). Aman dijalankan ulang.
-- Dipanggil Edge Function `delete-account` (service role) setelah foto struk dihapus dari Storage, lalu fungsi itu
-- menghapus akun auth. Pengguna tidak bisa memanggilnya langsung.
--
-- Ini satu-satunya hapus permanen data milik pengguna: permintaan hapus akun berarti datanya benar-benar hilang,
-- jadi aturan soft delete tidak berlaku di sini.
--
-- Data patungan dipakai bersama orang lain, jadi tidak ikut hilang bila itu mengubah saldo orang lain:
-- 1. Grup milik pengguna yang masih punya anggota berakun lain: kepemilikan pindah ke anggota berakun yang paling
--    lama bergabung. Grup tanpa anggota berakun lain (hanya pengguna dan tamu) dihapus seluruhnya; tidak ada orang
--    lain yang bisa membukanya.
-- 2. Keanggotaan pengguna di grup yang tetap ada menjadi tamu bernama sama (atau "Mantan anggota" bila nama kosong).
--    Pengeluaran yang dia bayar, porsinya, dan pelunasannya tetap ada, sehingga saldo anggota lain tidak berubah
--    dan tamu itu bisa ditautkan lagi ke akun baru (claim_guest) bila orangnya kembali.
-- 3. Data pribadi (profil, dompet, transaksi, kategori, budget, struk, target, langganan, insight, kuota) dihapus.
--    Pencatat (created_by) pengeluaran dan pelunasan di grup lain menjadi kosong lewat `on delete set null`.
-- =====================================================================

create or replace function public.delete_user_data(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_group uuid;
  v_heir uuid;
begin
  if p_user is null then raise exception 'invalid_user'; end if;

  for v_group in select id from groups where owner_id = p_user order by id for update loop
    -- Satu perubahan per grup pada satu waktu (sama dengan record_settlement dan claim_guest).
    perform pg_advisory_xact_lock(hashtextextended(v_group::text, 0));
    select user_id into v_heir from group_members
    where group_id = v_group and user_id is not null and user_id <> p_user
    order by joined_at, id limit 1;

    if v_heir is null then
      delete from groups where id = v_group;  -- anggota tamu, pengeluaran, dan pelunasannya ikut (cascade)
    else
      update groups set owner_id = v_heir where id = v_group;
      update group_members set role = 'owner' where group_id = v_group and user_id = v_heir;
    end if;
  end loop;

  update group_members
  set user_id = null,
      role = 'member',
      guest_name = coalesce((select nullif(trim(display_name), '') from profiles where id = p_user), 'Mantan anggota')
  where user_id = p_user;

  -- Semua data pribadi ikut terhapus lewat `on delete cascade` ke profiles.
  delete from profiles where id = p_user;
end $$;
revoke all on function public.delete_user_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_user_data(uuid) to service_role;
