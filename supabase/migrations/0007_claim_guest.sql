-- =====================================================================
-- 0007 Tautkan tamu ke akun (A10). Aman dijalankan ulang.
-- Masalah: tamu yang ditambahkan sebelum orangnya bergabung tetap jadi anggota terpisah dari akunnya,
-- sehingga utang dan porsinya menempel di baris tamu. claim_guest memindahkan semua rujukan tamu ke akun
-- tujuan lalu menghapus baris tamu. Jumlah uang tidak berubah: porsi dan pelunasan hanya berpindah pemilik.
-- =====================================================================

-- Pelunasan antara tamu dan akun tujuan menjadi "dari X ke X" setelah digabung. Baris itu di-soft-delete
-- (pengaruhnya ke saldo gabungan memang nol: +jumlah untuk pengirim, -jumlah untuk penerima, orangnya sama),
-- tetapi tetap disimpan sebagai riwayat. Karena itu constraint 0001 "from <> to" dilonggarkan hanya untuk baris
-- yang sudah dibatalkan; pelunasan aktif tetap wajib dua orang berbeda.
do $$
declare c text;
begin
  -- Constraint 0001 tidak bernama; cari dari definisinya.
  for c in select conname from pg_constraint
           where conrelid = 'public.settlements'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) = 'CHECK ((from_member <> to_member))' loop
    execute format('alter table public.settlements drop constraint %I', c);
  end loop;
end $$;
alter table settlements drop constraint if exists settlements_distinct_members;
alter table settlements add constraint settlements_distinct_members
  check (from_member <> to_member or deleted_at is not null);

-- Tautkan tamu `p_guest_member` ke akun `p_target_member` di grup yang sama.
-- Boleh dilakukan pembuat grup (ke akun mana pun), atau pemilik akun tujuan sendiri ("Ini saya").
create or replace function public.claim_guest(p_group_id uuid, p_guest_member uuid, p_target_member uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_target_user uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not is_group_member(p_group_id) then raise exception 'not_member'; end if;

  if not exists (select 1 from group_members
                 where id = p_guest_member and group_id = p_group_id
                   and user_id is null and guest_name is not null) then
    raise exception 'invalid_member';
  end if;
  select user_id into v_target_user from group_members
  where id = p_target_member and group_id = p_group_id and user_id is not null;
  if not found then raise exception 'invalid_member'; end if;

  if not (is_group_owner(p_group_id) or v_target_user = auth.uid()) then
    raise exception 'not_allowed';
  end if;

  -- Satu perubahan saldo per grup pada satu waktu (sama dengan record_settlement).
  perform pg_advisory_xact_lock(hashtextextended(p_group_id::text, 0));

  -- Semua kolom yang merujuk group_members.id (0001): shared_expenses.paid_by, expense_splits.member_id,
  -- item_assignments.member_id, settlements.from_member, settlements.to_member.
  update shared_expenses set paid_by = p_target_member where paid_by = p_guest_member;

  -- expense_splits unik per (pengeluaran, anggota): bila akun tujuan sudah punya porsi di pengeluaran yang sama,
  -- porsi tamu dijumlahkan ke baris akun (persen juga), lalu baris tamu dihapus.
  update expense_splits t
  set share_amount = t.share_amount + g.share_amount,
      percent = case when t.percent is null and g.percent is null then null
                     else coalesce(t.percent, 0) + coalesce(g.percent, 0) end
  from expense_splits g
  where g.member_id = p_guest_member and t.member_id = p_target_member
    and t.shared_expense_id = g.shared_expense_id;
  delete from expense_splits g
  using expense_splits t
  where g.member_id = p_guest_member and t.member_id = p_target_member
    and t.shared_expense_id = g.shared_expense_id;
  update expense_splits set member_id = p_target_member where member_id = p_guest_member;

  -- item_assignments berkunci (item, anggota): bila bentrok, bobot dijumlahkan ke baris akun, baris tamu dihapus.
  update item_assignments t
  set weight = t.weight + g.weight
  from item_assignments g
  where g.member_id = p_guest_member and t.member_id = p_target_member and t.item_id = g.item_id;
  delete from item_assignments g
  using item_assignments t
  where g.member_id = p_guest_member and t.member_id = p_target_member and t.item_id = g.item_id;
  update item_assignments set member_id = p_target_member where member_id = p_guest_member;

  -- Pelunasan antara tamu dan akun tujuan menjadi dari X ke X: dipindahkan sekaligus dibatalkan (lihat atas).
  update settlements
  set from_member = p_target_member, to_member = p_target_member, deleted_at = coalesce(deleted_at, now())
  where group_id = p_group_id
    and ((from_member = p_guest_member and to_member = p_target_member)
      or (from_member = p_target_member and to_member = p_guest_member));
  update settlements set from_member = p_target_member where from_member = p_guest_member;
  update settlements set to_member = p_target_member where to_member = p_guest_member;

  -- Satu-satunya hapus permanen di sini: baris tamu sudah tidak dirujuk apa pun, dan group_members tidak punya
  -- deleted_at (aturan soft delete hanya untuk tabel yang punya kolom itu). Baris tamu yang tersisa akan muncul
  -- ganda di daftar anggota dan saldo.
  delete from group_members where id = p_guest_member;

  return p_target_member;
end $$;
revoke all on function public.claim_guest(uuid, uuid, uuid) from public, anon;
grant execute on function public.claim_guest(uuid, uuid, uuid) to authenticated;
