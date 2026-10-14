-- =====================================================================
-- Uji izin patungan (0004 + 0006) dengan akun biasa. Jalankan di Supabase SQL Editor setelah 0006.
--
-- Seluruh uji adalah SATU blok DO yang selalu diakhiri error berisi ringkasan:
--   "LULUS: semua N skenario ..."  atau  "GAGAL x dari N: ...".
-- Error itu membatalkan semua data uji (akun, grup, pengeluaran) seperti ROLLBACK, dan pesannya
-- terlihat di SQL Editor (yang hanya menampilkan hasil pernyataan terakhir). Peran dan identitas
-- diganti per skenario dengan set_config(..., true) = SET LOCAL role / request.jwt.claims.
-- =====================================================================
do $$
declare
  v jsonb;
  vg uuid;
  vcode text;
  vr uuid;
  cases text[] := array[
    -- label, akun, SQL, harapan: true | rows:N | err:<kode error atau sqlstate>
    array['Pemilik tidak bisa menyisipkan akun lain sebagai anggota', 'O',
      $q$insert into group_members (group_id, user_id) values ('{g}', '{D}')$q$, 'err:42501'],
    array['Anggota menambah tamu', 'B',
      $q$insert into group_members (group_id, guest_name) values ('{g}', 'Tamu Tiga')$q$, 'rows:1'],
    array['Nama tamu lebih dari 40 huruf ditolak', 'B',
      $q$insert into group_members (group_id, guest_name) values ('{g}', repeat('x', 41))$q$, 'err:42501'],
    array['Tamu berperan pemilik ditolak', 'B',
      $q$insert into group_members (group_id, guest_name, role) values ('{g}', 'Bos', 'owner')$q$, 'err:42501'],
    array['Bukan anggota tidak bisa menambah tamu', 'D',
      $q$insert into group_members (group_id, guest_name) values ('{g}', 'Penyusup')$q$, 'err:42501'],
    array['anon tidak bisa memanggil is_group_member', 'anon',
      $q$select is_group_member('{g}')$q$, 'err:42501'],
    array['create_group menolak nama kosong', 'O',
      $q$select create_group('  ')$q$, 'err:invalid_name'],

    array['Insert langsung ke shared_expenses ditolak', 'B',
      $q$insert into shared_expenses (group_id, paid_by, created_by, title, total_amount) values ('{g}', '{mB}', '{B}', 'X', 10)$q$, 'err:42501'],
    array['B mencatat E1 lewat rpc (B bayar 300, rata O/B/C)', 'B',
      $q$select create_shared_expense('{g}', '{mB}', 'E1', 300, 0, 0, 0, 'equal', null, null, null,
         '[{"member_id":"{mO}","share_amount":100},{"member_id":"{mB}","share_amount":100},{"member_id":"{mC}","share_amount":100}]', '{k1}') is not null$q$, 'true'],
    array['Kirim ulang dengan client_id sama: id sama, tidak dobel', 'B',
      $q$select create_shared_expense('{g}', '{mB}', 'E1', 300, 0, 0, 0, 'equal', null, null, null,
         '[{"member_id":"{mO}","share_amount":100},{"member_id":"{mB}","share_amount":100},{"member_id":"{mC}","share_amount":100}]', '{k1}')
         = (select id from shared_expenses where client_id = '{k1}')
         and (select count(*) from shared_expenses where group_id = '{g}') = 1$q$, 'true'],
    array['client_id milik orang lain ditolak', 'C',
      $q$select create_shared_expense('{g}', '{mC}', 'E1', 300, 0, 0, 0, 'equal', null, null, null,
         '[{"member_id":"{mC}","share_amount":300}]', '{k1}')$q$, 'err:invalid_client_id'],
    array['Insert langsung ke expense_splits ditolak', 'B',
      $q$insert into expense_splits (shared_expense_id, member_id, share_amount) select id, '{t1}', 1 from shared_expenses where client_id = '{k1}'$q$, 'err:42501'],
    array['Ubah langsung kolom selain deleted_at ditolak', 'B',
      $q$update shared_expenses set title = 'X' where client_id = '{k1}'$q$, 'err:42501'],
    array['Hapus permanen pengeluaran ditolak', 'B',
      $q$delete from shared_expenses where client_id = '{k1}'$q$, 'err:42501'],
    array['Porsi bukan bilangan bulat ditolak', 'B',
      $q$select create_shared_expense('{g}', '{mB}', 'X', 300, 0, 0, 0, 'exact', null, null, null,
         '[{"member_id":"{mB}","share_amount":150.5},{"member_id":"{mC}","share_amount":149.5}]')$q$, 'err:invalid_amount'],
    array['Peserta dobel ditolak', 'B',
      $q$select create_shared_expense('{g}', '{mB}', 'X', 300, 0, 0, 0, 'exact', null, null, null,
         '[{"member_id":"{mB}","share_amount":150},{"member_id":"{mB}","share_amount":150}]')$q$, 'err:duplicate_member'],
    array['Pajak negatif ditolak', 'B',
      $q$select create_shared_expense('{g}', '{mB}', 'X', 300, -1, 0, 0, 'equal', null, null, null,
         '[{"member_id":"{mB}","share_amount":300}]')$q$, 'err:invalid_amount'],
    array['Harga item 0 ditolak', 'B',
      $q$select create_shared_expense('{g}', '{mB}', 'X', 100, 0, 0, 0, 'by_item', null, null,
         '[{"name":"A","price":100,"assignees":[{"member_id":"{mB}"}]},{"name":"B","price":0,"assignees":[{"member_id":"{mB}"}]}]',
         '[{"member_id":"{mB}","share_amount":100}]')$q$, 'err:invalid_price'],
    array['Bobot penanggung 0 ditolak', 'B',
      $q$select create_shared_expense('{g}', '{mB}', 'X', 100, 0, 0, 0, 'by_item', null, null,
         '[{"name":"A","price":100,"assignees":[{"member_id":"{mB}","weight":0}]}]',
         '[{"member_id":"{mB}","share_amount":100}]')$q$, 'err:invalid_weight'],
    array['Struk milik orang lain ditolak', 'B',
      $q$select create_shared_expense('{g}', '{mB}', 'X', 100, 0, 0, 0, 'equal', null, '{rD}', null,
         '[{"member_id":"{mB}","share_amount":100}]')$q$, 'err:invalid_receipt'],
    array['Jumlah porsi tidak sama dengan total ditolak', 'B',
      $q$select create_shared_expense('{g}', '{mB}', 'X', 100, 0, 0, 0, 'exact', null, null, null,
         '[{"member_id":"{mB}","share_amount":90}]')$q$, 'err:split_mismatch'],
    array['Bukan anggota tidak bisa mencatat pengeluaran', 'D',
      $q$select create_shared_expense('{g}', '{mB}', 'X', 100, 0, 0, 0, 'equal', null, null, null,
         '[{"member_id":"{mB}","share_amount":100}]')$q$, 'err:not_member'],

    -- Saldo sekarang: B +200, O -100, C -100.
    array['Insert langsung ke settlements ditolak', 'O',
      $q$insert into settlements (group_id, from_member, to_member, amount) values ('{g}', '{mO}', '{mB}', 100)$q$, 'err:42501'],
    array['Pihak lain tidak bisa mencatat pelunasan O ke B', 'C',
      $q$select record_settlement('{g}', '{mO}', '{mB}', 100, '{k2}')$q$, 'err:not_involved'],
    array['Jumlah pelunasan bukan bulat ditolak', 'O',
      $q$select record_settlement('{g}', '{mO}', '{mB}', 100.5, '{k2}')$q$, 'err:invalid_amount'],
    array['Pengirim sama dengan penerima ditolak', 'O',
      $q$select record_settlement('{g}', '{mO}', '{mO}', 100, '{k2}')$q$, 'err:invalid_member'],
    array['O melunasi B Rp100', 'O',
      $q$select record_settlement('{g}', '{mO}', '{mB}', 100, '{k3}') is not null$q$, 'true'],
    array['Kirim ulang pelunasan dengan client_id sama: id sama, tidak dobel', 'O',
      $q$select record_settlement('{g}', '{mO}', '{mB}', 100, '{k3}') = (select id from settlements where client_id = '{k3}')
         and (select count(*) from settlements where group_id = '{g}') = 1$q$, 'true'],
    array['Pelunasan kedua dari perangkat lain ditolak', 'O',
      $q$select record_settlement('{g}', '{mO}', '{mB}', 100, '{k4}')$q$, 'err:already_settled'],
    array['Pelunasan melebihi utang ditolak', 'C',
      $q$select record_settlement('{g}', '{mC}', '{mB}', 150, '{k5}')$q$, 'err:already_settled'],
    array['C melunasi B Rp100', 'C',
      $q$select record_settlement('{g}', '{mC}', '{mB}', 100, '{k5}') is not null$q$, 'true'],
    array['B mencatat E2: dibayar Tamu1, ditanggung Tamu1 dan Tamu2', 'B',
      $q$select create_shared_expense('{g}', '{t1}', 'E2', 200, 0, 0, 0, 'equal', null, null, null,
         '[{"member_id":"{t1}","share_amount":100},{"member_id":"{t2}","share_amount":100}]', '{k6}') is not null$q$, 'true'],
    array['Anggota mana pun bisa mencatat pelunasan antar-tamu', 'C',
      $q$select record_settlement('{g}', '{t2}', '{t1}', 100, '{k7}') is not null$q$, 'true'],
    array['Bukan anggota tidak bisa mencatat pelunasan', 'D',
      $q$select record_settlement('{g}', '{t2}', '{t1}', 1, null)$q$, 'err:not_member'],
    array['created_by pelunasan = akun pencatat', 'B',
      $q$select (select created_by from settlements where client_id = '{k3}') = '{O}'
         and (select created_by from settlements where client_id = '{k7}') = '{C}'$q$, 'true'],
    array['Semua saldo grup 0 setelah dilunasi', 'B',
      $q$select not exists (select 1 from group_member_balances where group_id = '{g}' and net_balance <> 0)
         and (select count(*) from group_member_balances where group_id = '{g}') = 6$q$, 'true'],
    array['rpc tanpa client_id tetap jalan (aplikasi versi lama)', 'C',
      $q$select create_shared_expense('{g}', '{mC}', 'E3', 100, 0, 0, 0, 'equal', null, null, null,
         '[{"member_id":"{mC}","share_amount":100}]') is not null$q$, 'true'],

    array['Anggota lain tidak bisa menghapus E1 milik B', 'C',
      $q$update shared_expenses set deleted_at = now() where client_id = '{k1}'$q$, 'rows:0'],
    array['Pembuat grup bisa menghapus E2 (soft delete)', 'O',
      $q$update shared_expenses set deleted_at = now() where client_id = '{k6}'$q$, 'rows:1'],
    array['Pencatat bisa menghapus E1 (soft delete)', 'B',
      $q$update shared_expenses set deleted_at = now() where client_id = '{k1}'$q$, 'rows:1']
  ];
  c text[];
  q text;
  k text;
  n int;
  ok boolean;
  got text;
  total int := 0;
  fails text[] := '{}';
begin
  v := jsonb_build_object('O', gen_random_uuid(), 'B', gen_random_uuid(), 'C', gen_random_uuid(), 'D', gen_random_uuid(),
    'k1', gen_random_uuid(), 'k2', gen_random_uuid(), 'k3', gen_random_uuid(), 'k4', gen_random_uuid(),
    'k5', gen_random_uuid(), 'k6', gen_random_uuid(), 'k7', gen_random_uuid());

  -- Data awal: empat akun uji; D punya satu struk.
  insert into auth.users (id, email)
  select (v->>x)::uuid, 'uji-a9-' || lower(x) || '-' || left(v->>x, 8) || '@example.invalid'
  from unnest(array['O', 'B', 'C', 'D']) x;
  insert into receipts (user_id, image_path) values ((v->>'D')::uuid, 'uji/a9.jpg') returning id into vr;

  -- O membuat grup dan dua tamu, B dan C bergabung lewat kode: semuanya sebagai akun biasa.
  perform set_config('role', 'authenticated', true);
  foreach k in array array['O', 'B', 'C'] loop
    perform set_config('request.jwt.claim.sub', v->>k, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v->>k, 'role', 'authenticated')::text, true);
    if k = 'O' then
      vg := create_group('Uji A9');
      select invite_code into vcode from groups where id = vg;
      insert into group_members (group_id, guest_name) values (vg, 'Tamu1'), (vg, 'Tamu2');
    else
      perform join_group(vcode);
    end if;
  end loop;
  perform set_config('role', session_user::text, true);

  v := v || jsonb_build_object('g', vg, 'rD', vr,
    'mO', (select id from group_members where group_id = vg and user_id = (v->>'O')::uuid),
    'mB', (select id from group_members where group_id = vg and user_id = (v->>'B')::uuid),
    'mC', (select id from group_members where group_id = vg and user_id = (v->>'C')::uuid),
    't1', (select id from group_members where group_id = vg and guest_name = 'Tamu1'),
    't2', (select id from group_members where group_id = vg and guest_name = 'Tamu2'));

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
    raise exception 'LULUS: semua % skenario izin patungan. Data uji sudah dibatalkan.', total;
  end if;
  raise exception 'GAGAL % dari % skenario: %', array_length(fails, 1), total, array_to_string(fails, ' | ');
end $$;
