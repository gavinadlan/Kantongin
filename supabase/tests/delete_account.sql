-- =====================================================================
-- Uji delete_user_data (0008). Jalankan di Supabase lokal (scripts/run-sql-tests.sh) atau SQL Editor setelah 0008.
--
-- Pola sama dengan tes lain: SATU blok DO yang selalu diakhiri error berisi ringkasan
-- ("LULUS: ..." atau "GAGAL x dari N: ..."). Error itu membatalkan semua data uji seperti ROLLBACK.
--
-- Data: A akun yang dihapus, B dan C akun lain.
--   G1 milik A, B dan C bergabung. A bayar 300 (porsi A/B/C 100), B bayar 90 (porsi A/B/C 30), pelunasan B -> A 50.
--   G2 milik A, hanya tamu T. A bayar 100 (porsi A/T 50).
--   G3 milik B, A bergabung. B bayar 200 (porsi A/B 100).
--   Data pribadi A: dompet, kategori, transaksi, budget, struk.
-- =====================================================================
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  g1 uuid;
  g2 uuid;
  g3 uuid;
  code1 text;
  code3 text;
  ma1 uuid;
  mb1 uuid;
  mc1 uuid;
  ma2 uuid;
  mt2 uuid;
  ma3 uuid;
  mb3 uuid;
  w uuid;
  cat uuid;
  bal_b1 numeric;
  bal_c1 numeric;
  bal_b3 numeric;
  checks text[];
  results boolean[];
  fails text[] := '{}';
  r text;
begin
  insert into auth.users (id, email) values
    (a, 'uji-hapus-a-' || left(a::text, 8) || '@example.invalid'),
    (b, 'uji-hapus-b-' || left(b::text, 8) || '@example.invalid'),
    (c, 'uji-hapus-c-' || left(c::text, 8) || '@example.invalid');
  update profiles set display_name = 'Ani' where id = a;

  -- Grup dibuat lewat fungsi sebagai pengguna masing-masing (aturan 0006 tetap berlaku).
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', a, 'role', 'authenticated')::text, true);
  g1 := create_group('Uji hapus G1');
  g2 := create_group('Uji hapus G2');
  insert into group_members (group_id, guest_name) values (g2, 'T');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', b, 'role', 'authenticated')::text, true);
  g3 := create_group('Uji hapus G3');
  perform set_config('role', session_user::text, true);
  select invite_code into code1 from groups where id = g1;
  select invite_code into code3 from groups where id = g3;
  perform set_config('role', 'authenticated', true);
  perform join_group(code1);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform join_group(code1);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform join_group(code3);
  perform set_config('role', session_user::text, true);

  select id into ma1 from group_members where group_id = g1 and user_id = a;
  select id into mb1 from group_members where group_id = g1 and user_id = b;
  select id into mc1 from group_members where group_id = g1 and user_id = c;
  select id into ma2 from group_members where group_id = g2 and user_id = a;
  select id into mt2 from group_members where group_id = g2 and guest_name = 'T';
  select id into ma3 from group_members where group_id = g3 and user_id = a;
  select id into mb3 from group_members where group_id = g3 and user_id = b;
  -- Semua baris uji dibuat dalam satu transaksi (now() sama); C dibuat bergabung belakangan.
  update group_members set joined_at = joined_at + interval '1 minute' where id = mc1;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform create_shared_expense(g1, ma1, 'A bayar', 300, 0, 0, 0, 'equal', null, null, null,
    jsonb_build_array(jsonb_build_object('member_id', ma1, 'share_amount', 100),
                      jsonb_build_object('member_id', mb1, 'share_amount', 100),
                      jsonb_build_object('member_id', mc1, 'share_amount', 100)));
  perform create_shared_expense(g2, ma2, 'A bayar', 100, 0, 0, 0, 'equal', null, null, null,
    jsonb_build_array(jsonb_build_object('member_id', ma2, 'share_amount', 50),
                      jsonb_build_object('member_id', mt2, 'share_amount', 50)));
  perform set_config('request.jwt.claims', jsonb_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform create_shared_expense(g1, mb1, 'B bayar', 90, 0, 0, 0, 'equal', null, null, null,
    jsonb_build_array(jsonb_build_object('member_id', ma1, 'share_amount', 30),
                      jsonb_build_object('member_id', mb1, 'share_amount', 30),
                      jsonb_build_object('member_id', mc1, 'share_amount', 30)));
  perform create_shared_expense(g3, mb3, 'B bayar', 200, 0, 0, 0, 'equal', null, null, null,
    jsonb_build_array(jsonb_build_object('member_id', ma3, 'share_amount', 100),
                      jsonb_build_object('member_id', mb3, 'share_amount', 100)));
  perform set_config('role', session_user::text, true);
  insert into settlements (group_id, from_member, to_member, amount, created_by) values (g1, mb1, ma1, 50, a);

  -- Data pribadi A, termasuk transaksi yang merujuk dompet (on delete restrict).
  insert into wallets (user_id, name) values (a, 'Dompet uji') returning id into w;
  insert into categories (user_id, name, type) values (a, 'Kategori uji', 'expense') returning id into cat;
  insert into transactions (user_id, wallet_id, type, amount, category_id) values (a, w, 'expense', 25000, cat);
  insert into budgets (user_id, category_id, month, amount) values (a, cat, date '2026-11-01', 100000);
  insert into receipts (user_id, image_path) values (a, a::text || '/uji.jpg');

  select net_balance into bal_b1 from group_member_balances where member_id = mb1;
  select net_balance into bal_c1 from group_member_balances where member_id = mc1;
  select net_balance into bal_b3 from group_member_balances where member_id = mb3;

  -- Pengguna (termasuk A sendiri) dan anon tidak boleh memanggil fungsi ini.
  foreach r in array array['authenticated', 'anon'] loop
    perform set_config('role', r, true);
    begin
      perform delete_user_data(a);
      fails := fails || (r || ' bisa memanggil delete_user_data');
    exception when insufficient_privilege then null;
    end;
    perform set_config('role', session_user::text, true);
  end loop;

  perform set_config('role', 'service_role', true);
  perform delete_user_data(a);
  -- Aman dipanggil ulang (mis. Edge Function gagal di langkah hapus akun auth lalu dicoba lagi).
  perform delete_user_data(a);
  perform set_config('role', session_user::text, true);

  checks := array[
    'Profil A terhapus',
    'Dompet, kategori, transaksi, budget, struk A terhapus',
    'G2 (hanya tamu) terhapus beserta pengeluarannya',
    'G1 pindah ke B (paling lama bergabung) dan B jadi owner',
    'G3 milik B tetap',
    'Keanggotaan A di G1 dan G3 jadi tamu bernama Ani',
    'Pengeluaran, porsi, dan pelunasan G1 tetap',
    'Saldo B dan C di G1 tidak berubah, jumlah saldo G1 0',
    'Saldo B di G3 tidak berubah, jumlah saldo G3 0',
    'Pencatat pengeluaran dan pelunasan A menjadi kosong'
  ];
  results := array[
    not exists (select 1 from profiles where id = a),
    not exists (select 1 from wallets where user_id = a) and not exists (select 1 from categories where id = cat)
      and not exists (select 1 from transactions where user_id = a) and not exists (select 1 from budgets where user_id = a)
      and not exists (select 1 from receipts where user_id = a),
    not exists (select 1 from groups where id = g2) and not exists (select 1 from shared_expenses where group_id = g2)
      and not exists (select 1 from group_members where id = mt2),
    (select owner_id from groups where id = g1) = b
      and (select role from group_members where id = mb1) = 'owner',
    (select owner_id from groups where id = g3) = b,
    (select count(*) from group_members
     where id in (ma1, ma3) and user_id is null and guest_name = 'Ani' and role = 'member') = 2,
    (select count(*) from shared_expenses where group_id = g1) = 2
      and (select sum(share_amount) from expense_splits es join shared_expenses se on se.id = es.shared_expense_id
           where se.group_id = g1) = 390
      and (select count(*) from settlements where group_id = g1 and deleted_at is null) = 1,
    (select net_balance from group_member_balances where member_id = mb1) = bal_b1
      and (select net_balance from group_member_balances where member_id = mc1) = bal_c1
      and (select sum(net_balance) from group_member_balances where group_id = g1) = 0,
    (select net_balance from group_member_balances where member_id = mb3) = bal_b3
      and (select sum(net_balance) from group_member_balances where group_id = g3) = 0,
    not exists (select 1 from shared_expenses where group_id = g1 and created_by = a)
      and not exists (select 1 from settlements where group_id = g1 and created_by = a)
  ];
  for i in 1..array_length(checks, 1) loop
    if not coalesce(results[i], false) then fails := fails || checks[i]; end if;
  end loop;

  -- Langkah terakhir Edge Function (auth.admin.deleteUser) tidak boleh terhalang data sisa.
  begin
    delete from auth.users where id = a;
  exception when others then
    fails := fails || ('Hapus akun auth gagal: ' || sqlerrm);
  end;

  if coalesce(array_length(fails, 1), 0) = 0 then
    raise exception 'LULUS: semua % skenario hapus akun. Data uji sudah dibatalkan.', array_length(checks, 1) + 3;
  end if;
  raise exception 'GAGAL % skenario hapus akun: %', array_length(fails, 1), array_to_string(fails, ' | ');
end $$;
