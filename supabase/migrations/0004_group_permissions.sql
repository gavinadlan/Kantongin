-- =====================================================================
-- 0004 Izin patungan. Aman dijalankan ulang.
-- 1. Pengeluaran bersama beserta porsi, item, dan penugasan itemnya hanya bisa
--    diubah atau dihapus pencatatnya (created_by) atau pembuat grup. Semua anggota
--    tetap bisa membaca dan mencatat pengeluaran baru.
-- 2. Pelunasan bisa dibatalkan (mengisi deleted_at) oleh pencatatnya, pihak yang
--    terlibat, atau pembuat grup. Pelunasan tidak bisa dihapus permanen dan isinya
--    tidak bisa diubah. Alasan soft delete: event DELETE Realtime tidak tersaring RLS,
--    sedangkan UPDATE tetap tersaring RLS dan filter group_id.
-- =====================================================================

-- Pembuat grup. Cukup security invoker: pemilik selalu bisa membaca grupnya (RLS groups).
create or replace function public.is_group_owner(gid uuid) returns boolean
language sql stable set search_path = public as $$
  select exists (select 1 from groups where id = gid and owner_id = auth.uid());
$$;

-- Pencatat pengeluaran atau pembuat grupnya.
create or replace function public.can_edit_shared_expense(eid uuid) returns boolean
language sql stable set search_path = public as $$
  select exists (select 1 from shared_expenses
                 where id = eid and (created_by = auth.uid() or is_group_owner(group_id)));
$$;

-- ---------------------------------------------------------------------
-- Pengeluaran bersama (menggantikan kebijakan "for all" anggota dari 0001)
-- ---------------------------------------------------------------------
drop policy if exists "members shared expenses" on shared_expenses;
drop policy if exists "members read shared expenses" on shared_expenses;
create policy "members read shared expenses" on shared_expenses for select
  using (is_group_member(group_id));
drop policy if exists "members add shared expenses" on shared_expenses;
create policy "members add shared expenses" on shared_expenses for insert
  with check (is_group_member(group_id) and created_by = auth.uid());
drop policy if exists "editors update shared expenses" on shared_expenses;
create policy "editors update shared expenses" on shared_expenses for update
  using (created_by = auth.uid() or is_group_owner(group_id))
  with check (is_group_member(group_id) and (created_by = auth.uid() or is_group_owner(group_id)));
drop policy if exists "editors delete shared expenses" on shared_expenses;
create policy "editors delete shared expenses" on shared_expenses for delete
  using (created_by = auth.uid() or is_group_owner(group_id));

-- Porsi, item, dan penugasan item: dibaca semua anggota; ditambah, diubah, atau dihapus hanya oleh
-- yang boleh mengubah pengeluarannya. create_shared_expense (security invoker) tetap jalan karena
-- pemanggilnya adalah pencatat.
drop policy if exists "members expense splits" on expense_splits;
drop policy if exists "members read expense splits" on expense_splits;
create policy "members read expense splits" on expense_splits for select
  using (exists (select 1 from shared_expenses se where se.id = shared_expense_id and is_group_member(se.group_id)));
drop policy if exists "editors write expense splits" on expense_splits;
create policy "editors write expense splits" on expense_splits for all
  using (can_edit_shared_expense(shared_expense_id))
  with check (can_edit_shared_expense(shared_expense_id));

drop policy if exists "members expense items" on shared_expense_items;
drop policy if exists "members read expense items" on shared_expense_items;
create policy "members read expense items" on shared_expense_items for select
  using (exists (select 1 from shared_expenses se where se.id = shared_expense_id and is_group_member(se.group_id)));
drop policy if exists "editors write expense items" on shared_expense_items;
create policy "editors write expense items" on shared_expense_items for all
  using (can_edit_shared_expense(shared_expense_id))
  with check (can_edit_shared_expense(shared_expense_id));

drop policy if exists "members item assignments" on item_assignments;
drop policy if exists "members read item assignments" on item_assignments;
create policy "members read item assignments" on item_assignments for select
  using (exists (select 1 from shared_expense_items i join shared_expenses se on se.id = i.shared_expense_id
                 where i.id = item_id and is_group_member(se.group_id)));
drop policy if exists "editors write item assignments" on item_assignments;
create policy "editors write item assignments" on item_assignments for all
  using (exists (select 1 from shared_expense_items i where i.id = item_id and can_edit_shared_expense(i.shared_expense_id)))
  with check (exists (select 1 from shared_expense_items i where i.id = item_id and can_edit_shared_expense(i.shared_expense_id)));

-- ---------------------------------------------------------------------
-- Pelunasan
-- ---------------------------------------------------------------------
alter table settlements add column if not exists deleted_at timestamptz;
-- Pencatat pelunasan. Baris lama tetap null (pencatat tidak diketahui); baris baru diisi dari sesi.
alter table settlements add column if not exists created_by uuid references profiles(id) on delete set null;
alter table settlements alter column created_by set default auth.uid();

-- Pencatatnya, pihak yang terlibat (akun pengirim atau penerima), atau pembuat grup.
create or replace function public.can_cancel_settlement(gid uuid, from_mid uuid, to_mid uuid, recorder uuid)
returns boolean language sql stable set search_path = public as $$
  select coalesce(recorder = auth.uid(), false)
      or is_group_owner(gid)
      or exists (select 1 from group_members where id in (from_mid, to_mid) and user_id = auth.uid());
$$;

drop policy if exists "members settlements" on settlements;
drop policy if exists "members read settlements" on settlements;
create policy "members read settlements" on settlements for select
  using (is_group_member(group_id));
drop policy if exists "members add settlements" on settlements;
create policy "members add settlements" on settlements for insert
  with check (is_group_member(group_id) and created_by = auth.uid());
-- Tanpa kebijakan delete: hapus permanen ditolak. Membatalkan = mengisi deleted_at.
drop policy if exists "involved cancel settlements" on settlements;
create policy "involved cancel settlements" on settlements for update
  using (can_cancel_settlement(group_id, from_member, to_member, created_by));
-- Selain deleted_at, isi pelunasan tidak bisa diubah.
revoke update on settlements from anon, authenticated;
grant update (deleted_at) on settlements to authenticated;

-- Sama dengan view di 0001, ditambah penyaring deleted_at pada pelunasan.
create or replace view group_member_balances with (security_invoker = true) as
with paid as (
  select se.group_id, se.paid_by as member_id, sum(se.total_amount) as amt
  from shared_expenses se where se.deleted_at is null
  group by se.group_id, se.paid_by
),
owed as (
  select se.group_id, es.member_id, sum(es.share_amount) as amt
  from expense_splits es
  join shared_expenses se on se.id = es.shared_expense_id and se.deleted_at is null
  group by se.group_id, es.member_id
),
sent as (
  select group_id, from_member as member_id, sum(amount) as amt
  from settlements where deleted_at is null
  group by group_id, from_member
),
received as (
  select group_id, to_member as member_id, sum(amount) as amt
  from settlements where deleted_at is null
  group by group_id, to_member
)
select
  gm.group_id,
  gm.id as member_id,
  coalesce(p.amt, 0) - coalesce(o.amt, 0) + coalesce(s.amt, 0) - coalesce(r.amt, 0) as net_balance
from group_members gm
left join paid p     on p.group_id = gm.group_id and p.member_id = gm.id
left join owed o     on o.group_id = gm.group_id and o.member_id = gm.id
left join sent s     on s.group_id = gm.group_id and s.member_id = gm.id
left join received r on r.group_id = gm.group_id and r.member_id = gm.id;
