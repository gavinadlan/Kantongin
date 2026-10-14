-- =====================================================================
-- 0003 Nama anggota grup. RLS profiles tetap "own profile"; nama anggota lain
-- hanya terbaca lewat fungsi ini, dan hanya oleh sesama anggota grup. Aman dijalankan ulang.
-- =====================================================================

-- Nama tamu, atau display_name akun (null bila kosong; aplikasi memberi nama cadangan).
-- Bukan anggota grup = hasil kosong.
create or replace function public.group_member_names(p_group_id uuid)
returns table (member_id uuid, display_name text)
language sql stable security definer set search_path = public as $$
  select gm.id, coalesce(gm.guest_name, nullif(trim(p.display_name), ''))
  from group_members gm
  left join profiles p on p.id = gm.user_id
  where gm.group_id = p_group_id
    and is_group_member(p_group_id);
$$;
revoke all on function public.group_member_names(uuid) from public, anon;
grant execute on function public.group_member_names(uuid) to authenticated;
