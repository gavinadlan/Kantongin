-- =====================================================================
-- Uji claim_guest (0007) dengan akun biasa. Jalankan di Supabase SQL Editor setelah 0007.
--
-- Pola sama dengan group_hardening.sql: SATU blok DO yang selalu diakhiri error berisi ringkasan
-- ("LULUS: ..." atau "GAGAL x dari N: ..."). Error itu membatalkan semua data uji seperti ROLLBACK.
--
-- Data: O pembuat grup G, B dan C anggota, D bukan anggota. Tamu "fauzan" (T) mewakili B.
--   E1: O bayar 300, porsi O/T/B masing-masing 100.
--   E2: per item, O bayar 200, item "Nasi" ditanggung T dan B (porsi 100/100).
--   E3: dibayar tamu U 100, porsi U 50 dan C 50 (untuk uji pembuat grup menautkan U ke C).
--   Pelunasan T -> B 50 (jadi B -> B setelah digabung) dan T -> O 50 (jadi B -> O).
-- Grup lain H milik C dengan tamu X.
-- =====================================================================
do $$
declare
  v jsonb;
  vg uuid;
  vh uuid;
  vcode text;
  cases text[] := array[
    -- label, akun, SQL, harapan: true | rows:N | err:<kode error atau sqlstate>
    array['Bukan anggota ditolak', 'D',
      $q$select claim_guest('{g}', '{t}', '{mB}')$q$, 'err:not_member'],
    array['anon tidak bisa memanggil claim_guest', 'anon',
      $q$select claim_guest('{g}', '{t}', '{mB}')$q$, 'err:42501'],
    array['Anggota biasa tidak bisa menautkan tamu ke akun orang lain', 'B',
      $q$select claim_guest('{g}', '{t}', '{mC}')$q$, 'err:not_allowed'],
    array['Yang ditautkan harus tamu (akun ditolak)', 'O',
      $q$select claim_guest('{g}', '{mC}', '{mB}')$q$, 'err:invalid_member'],
    array['Tamu dari grup lain ditolak', 'O',
      $q$select claim_guest('{g}', '{x}', '{mB}')$q$, 'err:invalid_member'],
    array['Tujuan harus akun (tamu ditolak)', 'O',
      $q$select claim_guest('{g}', '{t}', '{u}')$q$, 'err:invalid_member'],

    array['B menautkan tamu fauzan ke akunnya sendiri ("Ini saya")', 'B',
      $q$select claim_guest('{g}', '{t}', '{mB}') = '{mB}'$q$, 'true'],
    array['Baris tamu terhapus', 'O',
      $q$select not exists (select 1 from group_members where id = '{t}')$q$, 'true'],
    array['Saldo B = saldo B lama + saldo tamu lama', 'O',
      $q$select (select net_balance from group_member_balances where member_id = '{mB}') = {balB} + {balT}$q$, 'true'],
    array['Saldo O tidak berubah', 'O',
      $q$select (select net_balance from group_member_balances where member_id = '{mO}') = {balO}$q$, 'true'],
    array['Porsi bentrok di E1 dijumlahkan (B 200), total porsi E1 tetap 300', 'O',
      $q$select (select share_amount from expense_splits where shared_expense_id = '{e1}' and member_id = '{mB}') = 200
         and (select sum(share_amount) from expense_splits where shared_expense_id = '{e1}') = 300
         and (select count(*) from expense_splits where shared_expense_id = '{e1}') = 2$q$, 'true'],
    array['Penugasan item bentrok di E2: bobot B jadi 2, total porsi E2 tetap 200', 'O',
      $q$select (select weight from item_assignments a join shared_expense_items i on i.id = a.item_id
                 where i.shared_expense_id = '{e2}' and a.member_id = '{mB}') = 2
         and (select count(*) from item_assignments a join shared_expense_items i on i.id = a.item_id
              where i.shared_expense_id = '{e2}') = 1
         and (select sum(share_amount) from expense_splits where shared_expense_id = '{e2}') = 200$q$, 'true'],
    array['Pelunasan tamu -> B jadi B -> B dan dibatalkan (soft delete)', 'O',
      $q$select from_member = '{mB}' and to_member = '{mB}' and deleted_at is not null
         from settlements where id = '{s1}'$q$, 'true'],
    array['Pelunasan tamu -> O jadi B -> O dan tetap aktif', 'O',
      $q$select from_member = '{mB}' and to_member = '{mO}' and deleted_at is null
         from settlements where id = '{s2}'$q$, 'true'],
    array['Total uang grup tetap: jumlah porsi, total pengeluaran, dan saldo 0', 'O',
      $q$select (select sum(es.share_amount) from expense_splits es join shared_expenses se on se.id = es.shared_expense_id
                 where se.group_id = '{g}') = {splitSum}
         and (select sum(total_amount) from shared_expenses where group_id = '{g}') = {totalSum}
         and (select sum(net_balance) from group_member_balances where group_id = '{g}') = 0$q$, 'true'],
    array['Tamu yang sudah ditautkan tidak bisa ditautkan lagi', 'B',
      $q$select claim_guest('{g}', '{t}', '{mB}')$q$, 'err:invalid_member'],

    array['Pembuat grup bisa menautkan tamu U ke akun C', 'O',
      $q$select claim_guest('{g}', '{u}', '{mC}') = '{mC}'$q$, 'true'],
    array['Pengeluaran yang dibayar tamu kini dibayar C, saldo C = C lama + U lama', 'O',
      $q$select (select paid_by from shared_expenses where id = '{e3}') = '{mC}'
         and (select net_balance from group_member_balances where member_id = '{mC}') = {balC} + {balU}$q$, 'true'],
    array['Saldo grup tetap 0 setelah semua penautan', 'C',
      $q$select (select sum(net_balance) from group_member_balances where group_id = '{g}') = 0
         and (select count(*) from group_members where group_id = '{g}') = 3$q$, 'true']
  ];
  c text[];
  q text;
  k text;
  n int;
  ok boolean;
  got text;
  total int := 0;
  fails text[] := '{}';
  ve uuid;
begin
  v := jsonb_build_object('O', gen_random_uuid(), 'B', gen_random_uuid(), 'C', gen_random_uuid(), 'D', gen_random_uuid());
  insert into auth.users (id, email)
  select (v->>x)::uuid, 'uji-a10-' || lower(x) || '-' || left(v->>x, 8) || '@example.invalid'
  from unnest(array['O', 'B', 'C', 'D']) x;

  -- O membuat grup G dan tamu fauzan (T) serta U; B dan C bergabung; C membuat grup H dengan tamu X.
  perform set_config('role', 'authenticated', true);
  foreach k in array array['O', 'B', 'C'] loop
    perform set_config('request.jwt.claim.sub', v->>k, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v->>k, 'role', 'authenticated')::text, true);
    if k = 'O' then
      vg := create_group('Uji A10');
      select invite_code into vcode from groups where id = vg;
      insert into group_members (group_id, guest_name) values (vg, 'fauzan'), (vg, 'U');
    else
      perform join_group(vcode);
    end if;
    if k = 'C' then
      vh := create_group('Grup lain');
      insert into group_members (group_id, guest_name) values (vh, 'X');
    end if;
  end loop;
  perform set_config('role', session_user::text, true);

  v := v || jsonb_build_object('g', vg,
    'mO', (select id from group_members where group_id = vg and user_id = (v->>'O')::uuid),
    'mB', (select id from group_members where group_id = vg and user_id = (v->>'B')::uuid),
    'mC', (select id from group_members where group_id = vg and user_id = (v->>'C')::uuid),
    't', (select id from group_members where group_id = vg and guest_name = 'fauzan'),
    'u', (select id from group_members where group_id = vg and guest_name = 'U'),
    'x', (select id from group_members where group_id = vh and guest_name = 'X'));

  -- Pengeluaran dicatat O lewat rpc (aturan uang 0006 tetap berlaku).
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v->>'O', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v->>'O', 'role', 'authenticated')::text, true);
  ve := create_shared_expense(vg, (v->>'mO')::uuid, 'E1', 300, 0, 0, 0, 'equal', null, null, null,
    jsonb_build_array(jsonb_build_object('member_id', v->>'mO', 'share_amount', 100),
                      jsonb_build_object('member_id', v->>'t', 'share_amount', 100),
                      jsonb_build_object('member_id', v->>'mB', 'share_amount', 100)));
  v := v || jsonb_build_object('e1', ve);
  ve := create_shared_expense(vg, (v->>'mO')::uuid, 'E2', 200, 0, 0, 0, 'by_item', null, null,
    jsonb_build_array(jsonb_build_object('name', 'Nasi', 'price', 200, 'assignees',
      jsonb_build_array(jsonb_build_object('member_id', v->>'t'), jsonb_build_object('member_id', v->>'mB')))),
    jsonb_build_array(jsonb_build_object('member_id', v->>'t', 'share_amount', 100),
                      jsonb_build_object('member_id', v->>'mB', 'share_amount', 100)));
  v := v || jsonb_build_object('e2', ve);
  ve := create_shared_expense(vg, (v->>'u')::uuid, 'E3', 100, 0, 0, 0, 'equal', null, null, null,
    jsonb_build_array(jsonb_build_object('member_id', v->>'u', 'share_amount', 50),
                      jsonb_build_object('member_id', v->>'mC', 'share_amount', 50)));
  v := v || jsonb_build_object('e3', ve);
  perform set_config('role', session_user::text, true);

  -- Pelunasan langsung (sebagai pemilik tabel) agar skenario tamu -> akun tujuan bisa dibuat.
  insert into settlements (group_id, from_member, to_member, amount) values (vg, (v->>'t')::uuid, (v->>'mB')::uuid, 50)
  returning id into ve;
  v := v || jsonb_build_object('s1', ve);
  insert into settlements (group_id, from_member, to_member, amount) values (vg, (v->>'t')::uuid, (v->>'mO')::uuid, 50)
  returning id into ve;
  v := v || jsonb_build_object('s2', ve);

  -- Keadaan sebelum penautan.
  v := v || jsonb_build_object(
    'balO', (select net_balance from group_member_balances where member_id = (v->>'mO')::uuid),
    'balB', (select net_balance from group_member_balances where member_id = (v->>'mB')::uuid),
    'balC', (select net_balance from group_member_balances where member_id = (v->>'mC')::uuid),
    'balT', (select net_balance from group_member_balances where member_id = (v->>'t')::uuid),
    'balU', (select net_balance from group_member_balances where member_id = (v->>'u')::uuid),
    'splitSum', (select sum(es.share_amount) from expense_splits es join shared_expenses se on se.id = es.shared_expense_id
                 where se.group_id = vg),
    'totalSum', (select sum(total_amount) from shared_expenses where group_id = vg));

  foreach c slice 1 in array cases loop
    total := total + 1;
    q := c[3];
    for k in select jsonb_object_keys(v) loop
      q := replace(q, '{' || k || '}', v->>k);
    end loop;

    if c[2] = 'anon' then
      perform set_config('role', 'anon', true);
      perform set_config('request.jwt.claim.sub', '', true);
      perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    else
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claim.sub', v->>c[2], true);
      perform set_config('request.jwt.claims', jsonb_build_object('sub', v->>c[2], 'role', 'authenticated')::text, true);
    end if;

    begin
      if c[4] = 'true' then
        execute q into ok;
        got := coalesce(ok::text, 'null');
        ok := coalesce(ok, false);
      elsif c[4] like 'rows:%' then
        execute q;
        get diagnostics n = row_count;
        got := 'rows:' || n;
        ok := got = c[4];
      else
        execute q;
        got := 'berhasil';
        ok := false;
      end if;
    exception when others then
      got := 'err:' || sqlstate || ' ' || sqlerrm;
      ok := c[4] in ('err:' || sqlstate, 'err:' || sqlerrm);
    end;

    perform set_config('role', session_user::text, true);
    if not ok then
      fails := fails || format('%s (harapan %s, hasil %s)', c[1], c[4], got);
    end if;
  end loop;

  if coalesce(array_length(fails, 1), 0) = 0 then
    raise exception 'LULUS: semua % skenario tautkan tamu. Data uji sudah dibatalkan.', total;
  end if;
  raise exception 'GAGAL % dari % skenario: %', array_length(fails, 1), total, array_to_string(fails, ' | ');
end $$;
