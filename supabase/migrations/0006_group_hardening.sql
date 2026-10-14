-- =====================================================================
-- 0006 Pengerasan patungan. Aman dijalankan ulang.
-- Sebelumnya aturan uang patungan hanya dijaga aplikasi dan fungsi, sementara tabelnya
-- masih bisa ditulis langsung lewat API. Setelah migrasi ini:
-- 1. Pengeluaran bersama (beserta porsi, item, penugasan) hanya bisa dibuat lewat rpc
--    create_shared_expense; langsung ke tabel hanya boleh mengisi deleted_at (soft delete).
-- 2. Pelunasan hanya lewat rpc record_settlement, yang menolak pelunasan melebihi utang
--    (mencegah pelunasan ganda dari dua perangkat).
-- 3. Anggota akun hanya masuk lewat create_group/join_group; tamu lewat kebijakan yang lebih ketat.
-- 4. Fungsi pembantu RLS tidak bisa dipanggil anon.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Pengeluaran bersama hanya lewat rpc
-- ---------------------------------------------------------------------
alter table shared_expenses add column if not exists client_id uuid unique;

revoke insert, update, delete on shared_expenses, expense_splits, shared_expense_items, item_assignments
  from anon, authenticated;
-- Soft delete tetap lewat API; siapa yang boleh diatur kebijakan "editors update shared expenses" (0004).
grant update (deleted_at) on shared_expenses to authenticated;

drop policy if exists "members add shared expenses" on shared_expenses;
drop policy if exists "editors delete shared expenses" on shared_expenses;
drop policy if exists "editors write expense splits" on expense_splits;
drop policy if exists "editors write expense items" on shared_expense_items;
drop policy if exists "editors write item assignments" on item_assignments;

drop function if exists public.create_shared_expense(uuid, uuid, text, numeric, numeric, numeric, numeric,
  split_method, timestamptz, uuid, jsonb, jsonb);

-- Pengeluaran bersama beserta item, penugasan item, dan porsi; semua atau tidak sama sekali.
-- p_items  = [{name, price, assignees:[{member_id, weight}]}]
-- p_splits = [{member_id, share_amount, percent}]
-- security definer: tabel tidak bisa ditulis langsung, jadi semua aturan dijaga di sini.
-- p_client_id: kirim ulang dengan id yang sama mengembalikan pengeluaran yang sudah tercatat.
create or replace function public.create_shared_expense(
  p_group_id uuid, p_paid_by uuid, p_title text, p_total numeric,
  p_tax numeric, p_service numeric, p_discount numeric,
  p_method split_method, p_occurred_at timestamptz, p_receipt_id uuid,
  p_items jsonb, p_splits jsonb, p_client_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_expense uuid;
  v_creator uuid;
  v_item uuid;
  it jsonb;
  a jsonb;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not is_group_member(p_group_id) then raise exception 'not_member'; end if;

  if p_client_id is not null then
    select id, created_by into v_expense, v_creator from shared_expenses where client_id = p_client_id;
    if found then
      if v_creator is distinct from auth.uid() then raise exception 'invalid_client_id'; end if;
      return v_expense;
    end if;
  end if;

  if p_total is null or p_total <= 0 or p_total <> trunc(p_total) then raise exception 'invalid_total'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'invalid_title'; end if;
  if coalesce(p_tax, 0) < 0 or coalesce(p_service, 0) < 0 or coalesce(p_discount, 0) < 0
     or coalesce(p_tax, 0) <> trunc(coalesce(p_tax, 0))
     or coalesce(p_service, 0) <> trunc(coalesce(p_service, 0))
     or coalesce(p_discount, 0) <> trunc(coalesce(p_discount, 0)) then
    raise exception 'invalid_amount';
  end if;
  if p_splits is null or jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'invalid_splits';
  end if;
  if p_items is not null and jsonb_typeof(p_items) <> 'array' then raise exception 'invalid_items'; end if;
  if p_receipt_id is not null and not exists (select 1 from receipts where id = p_receipt_id and user_id = auth.uid()) then
    raise exception 'invalid_receipt';
  end if;

  -- Pembayar dan semua anggota yang disebut harus milik grup ini.
  if not exists (select 1 from group_members where id = p_paid_by and group_id = p_group_id) then
    raise exception 'invalid_payer';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_splits) s
    where not exists (select 1 from group_members gm
                      where gm.id = (s->>'member_id')::uuid and gm.group_id = p_group_id)
  ) or exists (
    select 1 from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) i,
                  jsonb_array_elements(coalesce(i->'assignees', '[]'::jsonb)) x
    where not exists (select 1 from group_members gm
                      where gm.id = (x->>'member_id')::uuid and gm.group_id = p_group_id)
  ) then
    raise exception 'invalid_member';
  end if;
  if (select count(*) <> count(distinct s->>'member_id') from jsonb_array_elements(p_splits) s) then
    raise exception 'duplicate_member';
  end if;

  -- Uang selalu bilangan bulat rupiah.
  if exists (select 1 from jsonb_array_elements(p_splits) s
             where (s->>'share_amount') is null or (s->>'share_amount')::numeric < 0
                or (s->>'share_amount')::numeric <> trunc((s->>'share_amount')::numeric)) then
    raise exception 'invalid_amount';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) i
             where (i->>'price') is null or (i->>'price')::numeric <= 0
                or (i->>'price')::numeric <> trunc((i->>'price')::numeric)) then
    raise exception 'invalid_price';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) i,
                           jsonb_array_elements(coalesce(i->'assignees', '[]'::jsonb)) x
             where coalesce((x->>'weight')::numeric, 1) <= 0) then
    raise exception 'invalid_weight';
  end if;

  if (select sum((s->>'share_amount')::numeric) from jsonb_array_elements(p_splits) s) <> p_total then
    raise exception 'split_mismatch';
  end if;

  -- Per item: subtotal + pajak + service - diskon harus sama dengan total, dan tiap item punya penanggung.
  if p_method = 'by_item' then
    if p_items is null or jsonb_array_length(p_items) = 0 then
      raise exception 'invalid_items';
    end if;
    if exists (select 1 from jsonb_array_elements(p_items) i
               where jsonb_array_length(coalesce(i->'assignees', '[]'::jsonb)) = 0) then
      raise exception 'item_unassigned';
    end if;
    if (select sum((i->>'price')::numeric) from jsonb_array_elements(p_items) i)
       + coalesce(p_tax, 0) + coalesce(p_service, 0) - coalesce(p_discount, 0) <> p_total then
      raise exception 'items_mismatch';
    end if;
  end if;

  begin
    insert into shared_expenses (group_id, paid_by, created_by, title, total_amount, tax, service_charge,
                                 discount, method, receipt_id, occurred_at, client_id)
    values (p_group_id, p_paid_by, auth.uid(), trim(p_title), p_total, coalesce(p_tax, 0), coalesce(p_service, 0),
            coalesce(p_discount, 0), p_method, p_receipt_id, coalesce(p_occurred_at, now()), p_client_id)
    returning id into v_expense;
  exception when unique_violation then
    -- Dua kiriman bersamaan dengan client_id yang sama: yang kalah mengembalikan id pemenang.
    select id into v_expense from shared_expenses where client_id = p_client_id and created_by = auth.uid();
    if v_expense is null then raise; end if;
    return v_expense;
  end;

  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    insert into shared_expense_items (shared_expense_id, name, price)
    values (v_expense, it->>'name', (it->>'price')::numeric)
    returning id into v_item;
    for a in select * from jsonb_array_elements(coalesce(it->'assignees', '[]'::jsonb)) loop
      insert into item_assignments (item_id, member_id, weight)
      values (v_item, (a->>'member_id')::uuid, coalesce((a->>'weight')::numeric, 1));
    end loop;
  end loop;

  insert into expense_splits (shared_expense_id, member_id, share_amount, percent)
  select v_expense, (s->>'member_id')::uuid, (s->>'share_amount')::numeric, (s->>'percent')::numeric
  from jsonb_array_elements(p_splits) s;

  return v_expense;
end $$;
revoke all on function public.create_shared_expense(uuid, uuid, text, numeric, numeric, numeric, numeric,
  split_method, timestamptz, uuid, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.create_shared_expense(uuid, uuid, text, numeric, numeric, numeric, numeric,
  split_method, timestamptz, uuid, jsonb, jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Pelunasan hanya lewat rpc
-- ---------------------------------------------------------------------
alter table settlements add column if not exists client_id uuid unique;
drop policy if exists "members add settlements" on settlements;
revoke insert on settlements from anon, authenticated;

-- Catat pelunasan. Hanya pihak yang terlibat (akun pengirim/penerima), atau siapa pun bila keduanya tamu
-- (sama dengan canMarkSettled di aplikasi). Jumlah tidak boleh melebihi utang yang tersisa saat ini,
-- sehingga dua perangkat yang menandai lunas bersamaan tidak mencatat dua kali.
create or replace function public.record_settlement(
  p_group_id uuid, p_from uuid, p_to uuid, p_amount numeric, p_client_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_creator uuid;
  v_from_user uuid;
  v_to_user uuid;
  v_from_balance numeric;
  v_to_balance numeric;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not is_group_member(p_group_id) then raise exception 'not_member'; end if;
  if p_from is null or p_to is null or p_from = p_to then raise exception 'invalid_member'; end if;
  select user_id into v_from_user from group_members where id = p_from and group_id = p_group_id;
  if not found then raise exception 'invalid_member'; end if;
  select user_id into v_to_user from group_members where id = p_to and group_id = p_group_id;
  if not found then raise exception 'invalid_member'; end if;
  if p_amount is null or p_amount <= 0 or p_amount <> trunc(p_amount) then raise exception 'invalid_amount'; end if;
  if not (coalesce(v_from_user = auth.uid(), false) or coalesce(v_to_user = auth.uid(), false)
          or (v_from_user is null and v_to_user is null)) then
    raise exception 'not_involved';
  end if;

  -- Satu pelunasan per grup pada satu waktu; saldo dibaca setelah kunci didapat.
  perform pg_advisory_xact_lock(hashtextextended(p_group_id::text, 0));

  if p_client_id is not null then
    select id, created_by into v_id, v_creator from settlements where client_id = p_client_id;
    if found then
      if v_creator is distinct from auth.uid() then raise exception 'invalid_client_id'; end if;
      return v_id;
    end if;
  end if;

  select net_balance into v_from_balance from group_member_balances where group_id = p_group_id and member_id = p_from;
  select net_balance into v_to_balance from group_member_balances where group_id = p_group_id and member_id = p_to;
  if p_amount > least(-coalesce(v_from_balance, 0), coalesce(v_to_balance, 0)) then
    raise exception 'already_settled';
  end if;

  insert into settlements (group_id, from_member, to_member, amount, created_by, client_id)
  values (p_group_id, p_from, p_to, p_amount, auth.uid(), p_client_id)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.record_settlement(uuid, uuid, uuid, numeric, uuid) from public, anon;
grant execute on function public.record_settlement(uuid, uuid, uuid, numeric, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Anggota
-- ---------------------------------------------------------------------
-- Buat grup + pemilik sebagai anggota dalam satu transaksi. security definer karena kebijakan
-- "owner manage members" dihapus di bawah.
create or replace function public.create_group(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_group uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'invalid_name'; end if;
  insert into groups (name, owner_id) values (trim(p_name), auth.uid()) returning id into v_group;
  insert into group_members (group_id, user_id, role) values (v_group, auth.uid(), 'owner');
  return v_group;
end $$;
revoke all on function public.create_group(text) from public, anon;
grant execute on function public.create_group(text) to authenticated;

-- Akun hanya masuk lewat create_group/join_group; pemilik tidak bisa menyisipkan akun lain langsung.
drop policy if exists "owner manage members" on group_members;

drop policy if exists "members add guests" on group_members;
create policy "members add guests" on group_members for insert to authenticated
  with check (user_id is null and role = 'member' and guest_name is not null
              and char_length(trim(guest_name)) between 1 and 40 and is_group_member(group_id));

-- ---------------------------------------------------------------------
-- 4. Fungsi pembantu RLS hanya untuk akun yang masuk
-- ---------------------------------------------------------------------
revoke all on function public.is_group_member(uuid) from public, anon;
grant execute on function public.is_group_member(uuid) to authenticated;
revoke all on function public.is_group_owner(uuid) from public, anon;
grant execute on function public.is_group_owner(uuid) to authenticated;
revoke all on function public.can_edit_shared_expense(uuid) from public, anon;
grant execute on function public.can_edit_shared_expense(uuid) to authenticated;
revoke all on function public.can_cancel_settlement(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.can_cancel_settlement(uuid, uuid, uuid, uuid) to authenticated;
