-- =====================================================================
-- Kantongin - Skema Database (PostgreSQL / Supabase)
-- Jalankan di Supabase SQL Editor, atau simpan sebagai migrasi:
--   supabase/migrations/0001_init.sql
-- Konvensi: uang disimpan sebagai NUMERIC(14,2) (IDR), waktu sebagai TIMESTAMPTZ.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- ENUM
-- ---------------------------------------------------------------------
create type wallet_type      as enum ('cash', 'bank', 'ewallet', 'other');
create type category_type    as enum ('income', 'expense');
create type txn_type         as enum ('income', 'expense', 'transfer');
create type split_method     as enum ('equal', 'percent', 'exact', 'by_item');
create type member_role      as enum ('owner', 'member');
create type receipt_status   as enum ('processing', 'needs_review', 'confirmed', 'failed');
create type recurring_period as enum ('weekly', 'monthly', 'yearly');
create type insight_kind     as enum ('monthly_summary', 'anomaly', 'budget_suggestion', 'subscription', 'forecast');

-- ---------------------------------------------------------------------
-- Util: updated_at otomatis
-- ---------------------------------------------------------------------
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- ---------------------------------------------------------------------
-- PROFILES (1:1 dengan auth.users)
-- ---------------------------------------------------------------------
create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text not null default '',
  avatar_url    text,
  currency      text not null default 'IDR',
  month_start_day smallint not null default 1 check (month_start_day between 1 and 28), -- tanggal gajian
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger trg_profiles_updated before update on profiles
  for each row execute function set_updated_at();

-- Buat profil otomatis saat user mendaftar
create or replace function handle_new_user() returns trigger as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));
  return new;
end;
$$ language plpgsql security definer set search_path = public;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ---------------------------------------------------------------------
-- WALLETS
-- ---------------------------------------------------------------------
create table wallets (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references profiles(id) on delete cascade,
  name            text not null,
  type            wallet_type not null default 'cash',
  initial_balance numeric(14,2) not null default 0,
  color           text,
  icon            text,
  is_archived     boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);
create index idx_wallets_user on wallets(user_id) where deleted_at is null;
create trigger trg_wallets_updated before update on wallets
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- CATEGORIES (user_id NULL = kategori bawaan sistem)
-- ---------------------------------------------------------------------
create table categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references profiles(id) on delete cascade,
  parent_id   uuid references categories(id) on delete set null,
  name        text not null,
  type        category_type not null,
  icon        text,
  color       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index idx_categories_user on categories(user_id) where deleted_at is null;
create trigger trg_categories_updated before update on categories
  for each row execute function set_updated_at();

-- Kategori bawaan
insert into categories (user_id, name, type, icon) values
  (null, 'Makan & Minum',   'expense', 'utensils'),
  (null, 'Belanja Harian',  'expense', 'shopping-basket'),
  (null, 'Transportasi',    'expense', 'bus'),
  (null, 'Tagihan & Utilitas','expense','receipt'),
  (null, 'Hiburan',         'expense', 'film'),
  (null, 'Kesehatan',       'expense', 'heart-pulse'),
  (null, 'Pendidikan',      'expense', 'book'),
  (null, 'Belanja Online',  'expense', 'package'),
  (null, 'Langganan',       'expense', 'repeat'),
  (null, 'Lainnya',         'expense', 'ellipsis'),
  (null, 'Gaji',            'income',  'wallet'),
  (null, 'Bonus',           'income',  'gift'),
  (null, 'Pemasukan Lain',  'income',  'plus-circle');

-- ---------------------------------------------------------------------
-- RECEIPTS (hasil scan struk)
-- ---------------------------------------------------------------------
create table receipts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references profiles(id) on delete cascade,
  image_path      text not null,                -- path di Supabase Storage (bucket "receipts")
  status          receipt_status not null default 'processing',
  merchant        text,
  receipt_date    date,
  subtotal        numeric(14,2),
  tax             numeric(14,2) not null default 0,
  service_charge  numeric(14,2) not null default 0,
  discount        numeric(14,2) not null default 0,
  total           numeric(14,2),
  raw_result      jsonb,                        -- output mentah OCR/LLM untuk audit
  error_message   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index idx_receipts_user on receipts(user_id, created_at desc);
create trigger trg_receipts_updated before update on receipts
  for each row execute function set_updated_at();

create table receipt_items (
  id           uuid primary key default gen_random_uuid(),
  receipt_id   uuid not null references receipts(id) on delete cascade,
  name         text not null,
  quantity     numeric(10,2) not null default 1 check (quantity > 0),
  unit_price   numeric(14,2) not null default 0,
  total_price  numeric(14,2) not null default 0,
  category_id  uuid references categories(id) on delete set null,
  sort_order   int not null default 0
);
create index idx_receipt_items_receipt on receipt_items(receipt_id);

-- ---------------------------------------------------------------------
-- TRANSACTIONS
-- ---------------------------------------------------------------------
create table transactions (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references profiles(id) on delete cascade,
  wallet_id          uuid not null references wallets(id) on delete restrict,
  type               txn_type not null,
  amount             numeric(14,2) not null check (amount > 0),
  category_id        uuid references categories(id) on delete set null,
  transfer_wallet_id uuid references wallets(id) on delete restrict, -- tujuan jika type = transfer
  merchant           text,
  note               text,
  occurred_at        timestamptz not null default now(),
  receipt_id         uuid references receipts(id) on delete set null,
  shared_expense_id  uuid,                      -- FK ditambahkan setelah tabel shared_expenses dibuat
  recurring_id       uuid,                      -- FK ditambahkan setelah tabel recurring_rules dibuat
  client_id          uuid unique,               -- id dari aplikasi (offline-first, mencegah duplikat saat sync)
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,               -- soft delete agar sync bisa menyebarkan penghapusan
  constraint chk_transfer check (
    (type = 'transfer' and transfer_wallet_id is not null and transfer_wallet_id <> wallet_id)
    or (type <> 'transfer' and transfer_wallet_id is null)
  )
);
create index idx_txn_user_date   on transactions(user_id, occurred_at desc) where deleted_at is null;
create index idx_txn_user_cat    on transactions(user_id, category_id, occurred_at) where deleted_at is null;
create index idx_txn_wallet      on transactions(wallet_id) where deleted_at is null;
create index idx_txn_updated     on transactions(user_id, updated_at);   -- untuk delta sync
create trigger trg_txn_updated before update on transactions
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- BUDGETS (per kategori per bulan)
-- ---------------------------------------------------------------------
create table budgets (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles(id) on delete cascade,
  category_id  uuid not null references categories(id) on delete cascade,
  month        date not null,                   -- selalu tanggal 1, mis. 2026-11-01
  amount       numeric(14,2) not null check (amount >= 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, category_id, month),
  check (extract(day from month) = 1)
);
create trigger trg_budgets_updated before update on budgets
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- GOALS (target tabungan)
-- ---------------------------------------------------------------------
create table goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references profiles(id) on delete cascade,
  name           text not null,
  target_amount  numeric(14,2) not null check (target_amount > 0),
  current_amount numeric(14,2) not null default 0 check (current_amount >= 0),
  target_date    date,
  is_completed   boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger trg_goals_updated before update on goals
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- RECURRING RULES (langganan / transaksi berulang)
-- ---------------------------------------------------------------------
create table recurring_rules (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles(id) on delete cascade,
  name         text not null,
  amount       numeric(14,2) not null check (amount > 0),
  type         category_type not null default 'expense',
  period       recurring_period not null default 'monthly',
  next_due     date not null,
  wallet_id    uuid references wallets(id) on delete set null,
  category_id  uuid references categories(id) on delete set null,
  is_active    boolean not null default true,
  auto_detected boolean not null default false,  -- true jika ditemukan otomatis oleh sistem
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger trg_recurring_updated before update on recurring_rules
  for each row execute function set_updated_at();

alter table transactions
  add constraint fk_txn_recurring foreign key (recurring_id) references recurring_rules(id) on delete set null;

-- ---------------------------------------------------------------------
-- PATUNGAN (split bill)
-- ---------------------------------------------------------------------
create table groups (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  owner_id     uuid not null references profiles(id) on delete cascade,
  invite_code  text not null unique default encode(gen_random_bytes(6), 'hex'),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger trg_groups_updated before update on groups
  for each row execute function set_updated_at();

-- Anggota bisa user terdaftar (user_id) atau tamu (guest_name)
create table group_members (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references groups(id) on delete cascade,
  user_id     uuid references profiles(id) on delete cascade,
  guest_name  text,
  role        member_role not null default 'member',
  joined_at   timestamptz not null default now(),
  check ((user_id is not null) <> (guest_name is not null)),   -- salah satu saja
  unique (group_id, user_id)
);
create index idx_group_members_user on group_members(user_id);

create table shared_expenses (
  id              uuid primary key default gen_random_uuid(),
  group_id        uuid not null references groups(id) on delete cascade,
  paid_by         uuid not null references group_members(id) on delete restrict,
  created_by      uuid references profiles(id) on delete set null,
  title           text not null,
  total_amount    numeric(14,2) not null check (total_amount > 0),
  tax             numeric(14,2) not null default 0,
  service_charge  numeric(14,2) not null default 0,
  discount        numeric(14,2) not null default 0,
  method          split_method not null default 'equal',
  receipt_id      uuid references receipts(id) on delete set null,
  occurred_at     timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);
create index idx_shared_expenses_group on shared_expenses(group_id, occurred_at desc) where deleted_at is null;
create trigger trg_shared_expenses_updated before update on shared_expenses
  for each row execute function set_updated_at();

alter table transactions
  add constraint fk_txn_shared foreign key (shared_expense_id) references shared_expenses(id) on delete set null;

-- Item dari struk yang dibagi (metode by_item)
create table shared_expense_items (
  id                 uuid primary key default gen_random_uuid(),
  shared_expense_id  uuid not null references shared_expenses(id) on delete cascade,
  name               text not null,
  price              numeric(14,2) not null check (price >= 0)
);

create table item_assignments (
  item_id    uuid not null references shared_expense_items(id) on delete cascade,
  member_id  uuid not null references group_members(id) on delete cascade,
  weight     numeric(6,2) not null default 1 check (weight > 0),   -- patungan satu item oleh beberapa orang
  primary key (item_id, member_id)
);

-- Hasil akhir: porsi tiap anggota (sudah termasuk pajak, service, diskon proporsional)
create table expense_splits (
  id                 uuid primary key default gen_random_uuid(),
  shared_expense_id  uuid not null references shared_expenses(id) on delete cascade,
  member_id          uuid not null references group_members(id) on delete cascade,
  share_amount       numeric(14,2) not null check (share_amount >= 0),
  percent            numeric(5,2),
  unique (shared_expense_id, member_id)
);

-- Pelunasan antar anggota
create table settlements (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references groups(id) on delete cascade,
  from_member  uuid not null references group_members(id) on delete restrict,
  to_member    uuid not null references group_members(id) on delete restrict,
  amount       numeric(14,2) not null check (amount > 0),
  note         text,
  settled_at   timestamptz not null default now(),
  check (from_member <> to_member)
);
create index idx_settlements_group on settlements(group_id);

-- ---------------------------------------------------------------------
-- INSIGHTS (hasil analisis & saran hemat; disimpan agar tidak dihitung ulang)
-- ---------------------------------------------------------------------
create table insights (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  month       date not null,
  kind        insight_kind not null,
  payload     jsonb not null,        -- angka hasil hitung (dari SQL/kode, bukan dari LLM)
  narrative   text,                  -- kalimat penjelasan (dari LLM)
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index idx_insights_user_month on insights(user_id, month desc);

-- ---------------------------------------------------------------------
-- AI USAGE (pembatasan scan struk per hari)
-- ---------------------------------------------------------------------
create table ai_usage (
  user_id      uuid not null references profiles(id) on delete cascade,
  day          date not null default current_date,
  scan_count   int not null default 0,
  insight_count int not null default 0,
  primary key (user_id, day)
);

-- =====================================================================
-- VIEW
-- =====================================================================

-- Saldo tiap dompet = saldo awal + pemasukan - pengeluaran +/- transfer
create or replace view wallet_balances with (security_invoker = true) as
select
  w.id as wallet_id,
  w.user_id,
  w.name,
  w.initial_balance
    + coalesce(sum(case when t.type = 'income'  then t.amount end), 0)
    - coalesce(sum(case when t.type = 'expense' then t.amount end), 0)
    - coalesce(sum(case when t.type = 'transfer' and t.wallet_id = w.id then t.amount end), 0)
    + coalesce((select sum(t2.amount) from transactions t2
                where t2.transfer_wallet_id = w.id and t2.deleted_at is null), 0)
  as balance
from wallets w
left join transactions t on t.wallet_id = w.id and t.deleted_at is null
where w.deleted_at is null
group by w.id;

-- Realisasi vs budget per kategori per bulan
create or replace view budget_progress with (security_invoker = true) as
select
  b.id as budget_id,
  b.user_id,
  b.category_id,
  b.month,
  b.amount as budget_amount,
  coalesce(sum(t.amount), 0) as spent,
  b.amount - coalesce(sum(t.amount), 0) as remaining
from budgets b
left join transactions t
  on t.user_id = b.user_id
 and t.category_id = b.category_id
 and t.type = 'expense'
 and t.deleted_at is null
 and date_trunc('month', t.occurred_at) = b.month
group by b.id;

-- Saldo bersih tiap anggota grup (positif = dia dapat uang kembali, negatif = dia berutang)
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
  select group_id, from_member as member_id, sum(amount) as amt from settlements group by group_id, from_member
),
received as (
  select group_id, to_member as member_id, sum(amount) as amt from settlements group by group_id, to_member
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
-- Penyederhanaan utang (greedy: pasangkan saldo negatif terbesar dengan positif terbesar)
-- dilakukan di Edge Function / aplikasi menggunakan view ini.

-- =====================================================================
-- ROW LEVEL SECURITY
-- =====================================================================

-- Helper (security definer agar tidak rekursif pada policy group_members)
create or replace function is_group_member(gid uuid) returns boolean as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid());
$$ language sql security definer stable set search_path = public;

alter table profiles              enable row level security;
alter table wallets               enable row level security;
alter table categories            enable row level security;
alter table receipts              enable row level security;
alter table receipt_items         enable row level security;
alter table transactions          enable row level security;
alter table budgets               enable row level security;
alter table goals                 enable row level security;
alter table recurring_rules       enable row level security;
alter table groups                enable row level security;
alter table group_members         enable row level security;
alter table shared_expenses       enable row level security;
alter table shared_expense_items  enable row level security;
alter table item_assignments      enable row level security;
alter table expense_splits        enable row level security;
alter table settlements           enable row level security;
alter table insights              enable row level security;
alter table ai_usage              enable row level security;

-- Data milik sendiri
create policy "own profile"     on profiles        for all using (id = auth.uid())      with check (id = auth.uid());
create policy "own wallets"     on wallets         for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own receipts"    on receipts        for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own transactions" on transactions   for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own budgets"     on budgets         for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own goals"       on goals           for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own recurring"   on recurring_rules for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own insights"    on insights        for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own ai usage"    on ai_usage        for select using (user_id = auth.uid());  -- tulis hanya via Edge Function (service role)

-- Kategori: lihat bawaan + milik sendiri; ubah hanya milik sendiri
create policy "read categories"  on categories for select using (user_id is null or user_id = auth.uid());
create policy "write categories" on categories for all    using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Item struk mengikuti struk induknya
create policy "own receipt items" on receipt_items for all
  using (exists (select 1 from receipts r where r.id = receipt_id and r.user_id = auth.uid()))
  with check (exists (select 1 from receipts r where r.id = receipt_id and r.user_id = auth.uid()));

-- Grup: hanya anggota
create policy "members read group"  on groups for select using (is_group_member(id) or owner_id = auth.uid());
create policy "create group"        on groups for insert with check (owner_id = auth.uid());
create policy "owner update group"  on groups for update using (owner_id = auth.uid());
create policy "owner delete group"  on groups for delete using (owner_id = auth.uid());

create policy "members read members" on group_members for select using (is_group_member(group_id));
create policy "owner manage members" on group_members for all
  using (exists (select 1 from groups g where g.id = group_id and g.owner_id = auth.uid()))
  with check (exists (select 1 from groups g where g.id = group_id and g.owner_id = auth.uid()));
-- Bergabung via invite_code dilakukan lewat Edge Function (service role), bukan insert langsung.

create policy "members shared expenses" on shared_expenses for all
  using (is_group_member(group_id)) with check (is_group_member(group_id));

create policy "members expense items" on shared_expense_items for all
  using (exists (select 1 from shared_expenses se where se.id = shared_expense_id and is_group_member(se.group_id)))
  with check (exists (select 1 from shared_expenses se where se.id = shared_expense_id and is_group_member(se.group_id)));

create policy "members item assignments" on item_assignments for all
  using (exists (select 1 from shared_expense_items i join shared_expenses se on se.id = i.shared_expense_id
                 where i.id = item_id and is_group_member(se.group_id)))
  with check (exists (select 1 from shared_expense_items i join shared_expenses se on se.id = i.shared_expense_id
                      where i.id = item_id and is_group_member(se.group_id)));

create policy "members expense splits" on expense_splits for all
  using (exists (select 1 from shared_expenses se where se.id = shared_expense_id and is_group_member(se.group_id)))
  with check (exists (select 1 from shared_expenses se where se.id = shared_expense_id and is_group_member(se.group_id)));

create policy "members settlements" on settlements for all
  using (is_group_member(group_id)) with check (is_group_member(group_id));

-- =====================================================================
-- STORAGE (jalankan di Supabase: bucket privat "receipts")
-- Path file: receipts/{user_id}/{receipt_id}.jpg
-- =====================================================================
-- insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false);
-- create policy "own receipt files" on storage.objects for all
--   using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text)
--   with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
