-- =====================================================================
-- B8 Evaluasi akurasi scan struk. HANYA MEMBACA (satu pernyataan select), tidak menulis apa pun.
--
-- Cara pakai: Supabase > SQL Editor > tempel seluruh isi berkas ini > Run. Hasilnya satu kolom `md`:
-- salin semua barisnya ke docs/scan-eval.md (bagian "Hasil"), menggantikan placeholder.
-- SQL Editor melewati RLS, jadi struk confirmed dari SEMUA akun ikut dihitung.
--
-- Pembanding: hasil model = receipts.raw_result (keluaran Gemini yang sudah divalidasi Edge Function);
-- versi akhir = kolom receipts, baris receipt_items, dan raw_result.draft (pembulatan), seperti disimpan layar periksa.
-- Durasi = raw_result.timing.function_ms (dicatat scan-receipt sejak 2026-11-29; struk lebih lama tanpa durasi).
-- Definisi field dikoreksi ada di docs/scan-eval.md.
-- =====================================================================
with base as (
  select
    r.id,
    r.created_at,
    r.merchant,
    r.receipt_date,
    r.tax,
    r.service_charge,
    r.discount,
    r.total,
    r.raw_result as m,
    r.raw_result -> 'draft' as d,
    -- Struk yang gagal dibaca lalu diisi manual tidak punya hasil model (raw_result tanpa "items").
    coalesce(r.raw_result ? 'items', false) as dibaca,
    (select t.amount from transactions t
      where t.receipt_id = r.id and t.deleted_at is null
      order by t.created_at limit 1) as amount,
    (r.raw_result -> 'timing' ->> 'function_ms')::numeric as durasi_ms
  from receipts r
  where r.status = 'confirmed'
),
-- Item dicocokkan sebagai multiset (nama persis setelah trim + harga), tidak per urutan,
-- agar menghapus satu item di tengah tidak membuat item sesudahnya terhitung berubah.
model_items as (
  select b.id, trim(i ->> 'name') as name, round((i ->> 'total_price')::numeric) as price
  from base b, jsonb_array_elements(coalesce(b.m -> 'items', '[]'::jsonb)) i
  where b.dibaca
),
final_items as (
  select ri.receipt_id as id, trim(ri.name) as name, round(ri.total_price) as price
  from receipt_items ri
  join base b on b.id = ri.receipt_id and b.dibaca
),
mi as (select *, row_number() over (partition by id, name, price) as k from model_items),
fi as (select *, row_number() over (partition by id, name, price) as k from final_items),
item_diff as (
  select
    coalesce(mi.id, fi.id) as id,
    count(*) filter (where fi.id is null) as only_model,
    count(*) filter (where mi.id is null) as only_final
  from mi
  full join fi on fi.id = mi.id and fi.name = mi.name and fi.price = mi.price and fi.k = mi.k
  group by 1
),
per as (
  select
    b.*,
    (coalesce(nullif(trim(b.m ->> 'merchant'), ''), '') <> coalesce(nullif(trim(b.merchant), ''), ''))::int as c_toko,
    ((b.m ->> 'date') is distinct from b.receipt_date::text)::int as c_tanggal,
    ((b.m ->> 'total')::numeric is distinct from b.total)::int as c_total,
    (coalesce((b.m ->> 'tax')::numeric, 0) <> b.tax)::int as c_pajak,
    (coalesce((b.m ->> 'service_charge')::numeric, 0) <> b.service_charge)::int as c_service,
    (coalesce((b.m ->> 'discount')::numeric, 0) <> b.discount)::int as c_diskon,
    (coalesce((b.m ->> 'rounding')::numeric, 0)
      <> coalesce((b.d ->> 'rounding')::numeric, (b.m ->> 'rounding')::numeric, 0))::int as c_bulat,
    (coalesce(x.only_model, 0) <> coalesce(x.only_final, 0))::int as c_jumlah_item,
    -- Item yang diubah di tempat (nama dan/atau harga); item yang ditambah/dihapus masuk "jumlah item".
    least(coalesce(x.only_model, 0), coalesce(x.only_final, 0))::int as c_item,
    -- Total cocok: total bacaan model sama dengan jumlah yang benar-benar dicatat sebagai transaksi.
    (b.m ->> 'total')::numeric = coalesce(b.amount, b.total) as total_cocok
  from base b
  left join item_diff x on x.id = b.id
),
scored as (
  select
    p.*,
    case when p.dibaca then
      p.c_toko + p.c_tanggal + p.c_total + p.c_pajak + p.c_service + p.c_diskon + p.c_bulat + p.c_jumlah_item + p.c_item
    end as koreksi,
    row_number() over (order by p.created_at) as no
  from per p
),
summary as (
  select
    count(*) as n,
    count(*) filter (where dibaca) as n_dibaca,
    count(*) filter (where koreksi <= 2) as n_le2,
    count(*) filter (where total_cocok) as n_total_cocok,
    count(durasi_ms) as n_durasi,
    percentile_cont(0.9) within group (order by durasi_ms) as p90_ms
  from scored
)
select md from (
  select 1 as part, 1 as n, format('- Struk confirmed: **%s** (dibaca model %s, gagal dibaca lalu diisi manual %s).',
    n, n_dibaca, n - n_dibaca) as md from summary
  union all
  select 1, 2, format('- Disimpan dengan koreksi <= 2 field: **%s dari %s (%s)**; target PRD >= 80%%. Struk yang diisi manual dihitung tidak memenuhi.',
    n_le2, n, coalesce(round(100.0 * n_le2 / nullif(n, 0))::text || '%', '-')) from summary
  union all
  select 1, 3, format('- Total cocok (bacaan model = jumlah transaksi): %s dari %s.', n_total_cocok, n_dibaca) from summary
  union all
  select 1, 4, case when n_durasi = 0
    then '- Persentil 90 durasi: belum ada data (struk dibaca sebelum timing dicatat, lihat "Mencatat durasi").'
    else format('- Persentil 90 durasi Edge Function: **%s detik** (dari %s struk); target PRD < 8 detik.',
      replace(round((p90_ms / 1000)::numeric, 1)::text, '.', ','), n_durasi) end from summary
  union all
  select 2, 1, ''
  union all
  select 2, 2, '| No | Tanggal scan | Toko | Koreksi | Field dikoreksi | Total cocok | Durasi |'
  union all
  select 2, 3, '| ---: | --- | --- | ---: | --- | --- | ---: |'
  union all
  select 3, s.no::int, format('| %s | %s | %s | %s | %s | %s | %s |',
    s.no,
    to_char(s.created_at at time zone 'Asia/Jakarta', 'YYYY-MM-DD'),
    replace(coalesce(nullif(trim(s.merchant), ''), '(tanpa nama)'), '|', '/'),
    coalesce(s.koreksi::text, '-'),
    case when not s.dibaca then 'gagal dibaca, diisi manual'
      else coalesce(nullif(concat_ws(', ',
        case when s.c_toko = 1 then 'toko' end,
        case when s.c_tanggal = 1 then 'tanggal' end,
        case when s.c_total = 1 then 'total' end,
        case when s.c_pajak = 1 then 'pajak' end,
        case when s.c_service = 1 then 'service' end,
        case when s.c_diskon = 1 then 'diskon' end,
        case when s.c_bulat = 1 then 'pembulatan' end,
        case when s.c_jumlah_item = 1 then 'jumlah item' end,
        case when s.c_item > 0 then format('item x%s', s.c_item) end), ''), '-') end,
    case when not s.dibaca then '-' when s.total_cocok then 'ya' else 'tidak' end,
    coalesce(replace(round(s.durasi_ms / 1000, 1)::text, '.', ',') || ' dtk', '-'))
  from scored s
) lines
order by part, n;
