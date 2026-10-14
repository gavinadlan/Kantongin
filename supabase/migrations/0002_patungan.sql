-- =====================================================================
-- 0002 Patungan: fungsi buat/gabung grup, pengeluaran bersama atomik,
-- kebijakan tamu, dan realtime. Aman dijalankan ulang.
-- =====================================================================

-- Buat grup + pemilik sebagai anggota dalam satu transaksi.
-- security invoker: RLS "create group" dan "owner manage members" mengizinkan pemilik.
create or replace function public.create_group(p_name text) returns uuid
language plpgsql security invoker set search_path = public as $$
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

-- Gabung lewat kode undangan. security definer karena RLS hanya mengizinkan pemilik menambah anggota.
create or replace function public.join_group(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_group uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select id into v_group from groups where invite_code = lower(trim(p_code));
  if v_group is null then raise exception 'invalid_code'; end if;
  insert into group_members (group_id, user_id) values (v_group, auth.uid())
    on conflict (group_id, user_id) do nothing;
  return v_group;
end $$;
revoke all on function public.join_group(text) from public, anon;
grant execute on function public.join_group(text) to authenticated;

-- Pengeluaran bersama beserta item, penugasan item, dan porsi; semua atau tidak sama sekali.
-- p_items  = [{name, price, assignees:[{member_id, weight}]}]
-- p_splits = [{member_id, share_amount, percent}]
-- security invoker: RLS "members ..." tetap berlaku.
create or replace function public.create_shared_expense(
  p_group_id uuid, p_paid_by uuid, p_title text, p_total numeric,
  p_tax numeric, p_service numeric, p_discount numeric,
  p_method split_method, p_occurred_at timestamptz, p_receipt_id uuid,
  p_items jsonb, p_splits jsonb
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_expense uuid;
  v_item uuid;
  it jsonb;
  a jsonb;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not is_group_member(p_group_id) then raise exception 'not_member'; end if;
  if p_total is null or p_total <= 0 then raise exception 'invalid_total'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'invalid_title'; end if;
  if p_splits is null or jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'invalid_splits';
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

  if (select sum((s->>'share_amount')::numeric) from jsonb_array_elements(p_splits) s) <> p_total then
    raise exception 'split_mismatch';
  end if;

  -- Per item: subtotal + pajak + service - diskon harus sama dengan total, dan tiap item punya penanggung.
  if p_method = 'by_item' then
    if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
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

  insert into shared_expenses (group_id, paid_by, created_by, title, total_amount, tax, service_charge,
                               discount, method, receipt_id, occurred_at)
  values (p_group_id, p_paid_by, auth.uid(), trim(p_title), p_total, coalesce(p_tax, 0), coalesce(p_service, 0),
          coalesce(p_discount, 0), p_method, p_receipt_id, coalesce(p_occurred_at, now()))
  returning id into v_expense;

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
  split_method, timestamptz, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.create_shared_expense(uuid, uuid, text, numeric, numeric, numeric, numeric,
  split_method, timestamptz, uuid, jsonb, jsonb) to authenticated;

-- Setiap anggota boleh menambah tamu (bukan akun).
drop policy if exists "members add guests" on group_members;
create policy "members add guests" on group_members for insert
  with check (user_id is null and guest_name is not null and is_group_member(group_id));

-- Realtime untuk tabel patungan.
do $$ declare t text; begin
  foreach t in array array['shared_expenses','settlements','group_members'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; end;
  end loop;
end $$;
