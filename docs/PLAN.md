# Rencana Pengerjaan Kantongin

Dokumen ini ditulis agar bisa dieksekusi bertahap oleh agen CLI (Claude Code, Codex, Gemini CLI, dll.).
Aturan umum proyek ada di `AGENTS.md`; **baca itu dulu**. Centang kotak `[ ]` menjadi `[x]` setiap langkah selesai.

## Cara memakai
Jalankan CLI di folder proyek, lalu beri satu perintah per sesi. Contoh:

> Baca `AGENTS.md` dan `docs/PLAN.md`. Kerjakan **Fase A, langkah A1 sampai A3** saja. Ikuti aturan dan definisi selesai di
> `AGENTS.md`. Jika sampai di langkah bertanda **[BERHENTI: pengguna]**, berhenti dan tulis instruksi yang harus saya jalankan.

Jangan menyuruh agen mengerjakan satu fase penuh sekaligus: kerjakan 2 sampai 4 langkah, uji, lalu lanjut.
Setelah langkah bertanda **[BERHENTI: pengguna]** selesai kamu lakukan, balas "sudah" agar agen melanjutkan.

## Status saat ini (selesai)
- Akun (daftar/masuk), dompet, transaksi (catat, daftar, hapus), kategori bawaan, Beranda.
- Budget per kategori per bulan, peringatan 80%/100% di form transaksi, salin dari bulan lalu.
- Patungan (Fase A, selesai dan diuji pengguna dengan dua akun): grup, kode undangan, tamu, pengeluaran bersama (rata, persen, nominal,
  per item), saldo, pelunasan dan pembatalannya, hapus pengeluaran, realtime. Logika murni di `src/features/groups/split.ts` dan `logic.ts`.
- Tautkan tamu ke akun (A10).
- Migrasi `0001`–`0007` sudah dijalankan pengguna di Supabase (`0005` scan struk, `0006` pengerasan patungan A9, `0007` tautkan tamu A10).
- Belum ada: scan struk, rilis beta, mode offline, insight.
- Desain baru "kartun tegas": semua layar sudah ditata ulang (UI4-1 sampai UI4-7). Tinggal pengecekan di HP oleh pengguna (UI4-8).
- Fase UI4 selesai dan dicek pengguna di iPhone (2026-11-25). Proyek di Expo SDK 58 (React Native 0.88); layar detail ada di stack di dalam tab.
- F2a (CI: cek tipe, unit test, export web) selesai; run pertama di GitHub hijau.
- F2b (tes SQL di CI) selesai; run pertama di GitHub hijau.
- Fase B: B1 sampai B6 selesai (B4 sampai B6 menunggu dicoba di HP); `scan-receipt` jalan di proyek asli dengan `gemini-3.5-flash-lite` (200 `needs_review` sekitar 10 detik, 409 saat diulang).
- Fase R sebagian (2026-12-01): keputusan tetap di Supabase gratis (R4) dengan ping anti-pause `.github/workflows/keepalive.yml`;
  lupa kata sandi, hapus akun (migrasi `0008_delete_account.sql`, Edge Function `delete-account`), dan Kirim masukan (R5). Menunggu
  pengguna: jalankan `0008`, deploy `delete-account`, isi secret GitHub dan Redirect URLs, uji di iPhone.
- Berikutnya: lanjutan Fase B dan Fase R (lihat "Urutan baru" setelah Fase D).

## Urutan dan ketergantungan

| Fase | Isi | Butuh online | Butuh dari pengguna |
| --- | --- | --- | --- |
| A | Patungan | ya | jalankan SQL migrasi, uji dengan 2 akun |
| B | Scan struk | ya | API key Gemini (gratis, Google AI Studio), login Supabase CLI, deploy fungsi |
| C | Mode offline (transaksi, dompet, budget) | tidak | uji di HP fisik |
| D | Insight dan saran hemat | ya | API key (sama dengan B), jalankan SQL |

Fase B bagian terakhir (hubungan ke patungan) mensyaratkan Fase A selesai. Fase C dikerjakan setelah A dan B karena
paling banyak mengubah lapisan data. Patungan dan scan struk memang butuh internet; offline hanya untuk pencatatan pribadi.
Urutan pengerjaan terbaru (termasuk Fase R, F, dan G) ada di "Urutan baru" setelah Fase D.

## Aturan khusus rencana ini
- **Sebelum mengubah apa pun**, jalankan `npm run typecheck && npm test` untuk memastikan titik awal bersih.
- **Riwayat migrasi**: `0001_init.sql` dijalankan manual di SQL Editor, jadi tabel riwayat Supabase CLI kosong. Bila pengguna
  ingin memakai `supabase db push`, jalankan dulu `npx supabase migration repair --status applied 0001`
  (setelah `supabase login` dan `supabase link --project-ref <ID>`), kalau tidak `0001` akan dijalankan ulang dan gagal.
  Cara paling sederhana: pengguna menempel tiap migrasi baru di SQL Editor secara berurutan.
- Kueri ke view/tabel dengan RLS harus diuji dengan **akun biasa**, bukan lewat SQL Editor (SQL Editor melewati RLS).
- Setiap fungsi SQL `security definer` wajib `set search_path = public` dan hak eksekusinya dibatasi (`revoke ... from public, anon`).

---

# Fase A: Patungan

**Tujuan**: grup, undang teman (akun atau tamu), bagi tagihan dengan 4 metode, lihat siapa berutang ke siapa, catat pelunasan, semua anggota
melihat perubahan secara realtime. Logika hitung sudah ada di `split.ts`; fase ini menambah database, API, dan layar.

**Keputusan desain**
- `shared_expenses.total_amount` = jumlah yang benar-benar dibayar pembayar = `subtotal + pajak + service − diskon`.
  Jumlah semua `expense_splits.share_amount` **harus sama persis** dengan `total_amount`.
- `shared_expense_items.price` = harga item (bagian subtotal). `item_assignments.weight` = bobot patungan satu item.
- Saldo anggota = view `group_member_balances` (`net_balance`: positif = akan menerima, negatif = harus membayar).
  Utang disederhanakan di aplikasi dengan `simplifyDebts` (jumlah saldo harus 0; bila tidak, tampilkan "Data grup tidak seimbang" dan jangan menebak).
- Bergabung ke grup tidak boleh lewat insert langsung (RLS hanya mengizinkan pemilik menambah anggota). Pakai fungsi `join_group`.
- Pembuatan grup dan pengeluaran bersama dibuat **atomik** lewat fungsi SQL agar tidak ada data setengah jadi.
- Hapus pengeluaran bersama = soft delete (`deleted_at`). Saldo di view sudah mengabaikan yang terhapus.

## A1. Migrasi `supabase/migrations/0002_patungan.sql`
- [x] Tulis berkas dengan isi berikut (idempoten):
  1. `create_group(p_name text) returns uuid`: `security invoker`; insert ke `groups (name, owner_id = auth.uid())`, lalu insert pemilik ke
     `group_members (role 'owner')`; kembalikan id grup. Pengguna belum menjadi anggota saat insert pertama, jadi pastikan kebijakan
     RLS yang ada tetap memungkinkan (pemilik boleh memasukkan dirinya lewat kebijakan "owner manage members"); bila gagal, ubah jadi `security definer`.
  2. `join_group(p_code text) returns uuid`:
     ```sql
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
     ```
  3. `create_shared_expense(...) returns uuid`, `security invoker` (RLS tetap berlaku), atomik. Parameter:
     `p_group_id uuid, p_paid_by uuid, p_title text, p_total numeric, p_tax numeric, p_service numeric, p_discount numeric,
     p_method split_method, p_occurred_at timestamptz, p_receipt_id uuid, p_items jsonb, p_splits jsonb`.
     `p_items` = `[{name, price, assignees:[{member_id, weight}]}]`; `p_splits` = `[{member_id, share_amount, percent}]`.
     Validasi (raise exception dengan kode pendek): `sum(share_amount) = p_total`; `p_paid_by` dan semua `member_id` milik `p_group_id`;
     `p_total > 0`. Lalu insert ke `shared_expenses`, `shared_expense_items`, `item_assignments`, `expense_splits`.
  4. Kebijakan tamu: setiap anggota boleh menambah tamu.
     ```sql
     drop policy if exists "members add guests" on group_members;
     create policy "members add guests" on group_members for insert
       with check (user_id is null and guest_name is not null and is_group_member(group_id));
     ```
  5. Realtime (aman bila diulang):
     ```sql
     do $$ declare t text; begin
       foreach t in array array['shared_expenses','settlements','group_members'] loop
         begin execute format('alter publication supabase_realtime add table public.%I', t);
         exception when duplicate_object then null; end;
       end loop;
     end $$;
     ```
- [x] **[BERHENTI: pengguna]** Minta pengguna menempel isi berkas di Supabase SQL Editor dan menekan Run. Tunggu konfirmasi "sukses".

## A2. Tipe dan API
- [x] Tambah tipe `Group`, `GroupMember`, `SharedExpense`, `ExpenseSplit`, `Settlement` di `src/types/database.ts`.
- [x] `src/features/groups/api.ts` (pola sama dengan `budgets/api.ts`): `useGroups()`, `useGroupMembers(groupId)`, `useCreateGroup()` (rpc `create_group`),
  `useJoinGroup()` (rpc `join_group`; petakan error `invalid_code` ke "Kode tidak ditemukan"), `useAddGuest()`, `useSharedExpenses(groupId)`
  (beserta splits), `useCreateSharedExpense()` (hitung porsi dengan `split.ts`, lalu rpc), `useDeleteSharedExpense()`,
  `useGroupBalances(groupId)` (view `group_member_balances` → `fromDb`), `useCreateSettlement()`.
- [x] `useGroupRealtime(groupId)`: satu channel Supabase, `postgres_changes` pada `shared_expenses`, `settlements`, `group_members` dengan
  `filter: group_id=eq.<id>`; setiap event meng-invalidate query grup itu. (`expense_splits` tidak punya `group_id`, jadi cukup refetch
  saat `shared_expenses` berubah; fungsi SQL atomik memastikan splits sudah ada saat event tiba.) Bersihkan channel saat unmount.

## A3. Daftar, buat, dan gabung grup
- [x] Ganti isi `app/(tabs)/groups.tsx`: daftar grup + tombol **Buat grup** dan **Gabung dengan kode**.
- [x] Layar/dialog buat grup (nama) dan gabung (input kode). Tampilkan kode undangan di detail grup dengan tombol **Bagikan**
  (`Share.share` berisi kode dan tautan `kantongin://group/join/<kode>`).
- [x] `app/group/join/[code].tsx`: tautan dalam (deep link) yang langsung memanggil gabung. Tetap sediakan input kode manual,
  karena di Expo Go skema `kantongin://` tidak berlaku.

## A3a. Migrasi `supabase/migrations/0003_member_names.sql`
RLS `profiles` hanya "own profile", jadi anggota tidak bisa membaca nama anggota lain. Jangan melonggarkan RLS itu.
- [x] Fungsi `group_member_names(p_group_id uuid) returns table (member_id uuid, display_name text)`: `security definer`,
  `set search_path = public`, hanya mengembalikan baris bila pemanggil anggota grup (`is_group_member`); nama = `guest_name` atau
  `profiles.display_name` (null bila kosong, aplikasi memberi nama cadangan). Hak eksekusi hanya `authenticated`.
- [x] **[BERHENTI: pengguna]** Minta pengguna menempel isi berkas di Supabase SQL Editor dan menekan Run. Tunggu konfirmasi "sukses".

## A4. Detail grup, saldo, pelunasan
- [x] `app/group/[id].tsx`: nama grup, kode undangan, daftar anggota (tombol **Tambah tamu**), daftar pengeluaran terbaru, dan kartu **Saldo**.
- [x] Kartu saldo: tampilkan `net_balance` tiap anggota dan daftar transfer hasil `simplifyDebts` ("A membayar B Rp25.000").
  Tombol **Tandai lunas** pada tiap transfer membuat baris `settlements`. Pengguna hanya boleh menandai transfer yang melibatkan dirinya. Transfer antar-tamu boleh ditandai anggota mana pun, karena tamu tidak punya akun (`canMarkSettled`).
- [x] Pengaman: bila `Object.values(balances)` tidak berjumlah 0, tampilkan pesan dan jangan menjalankan `simplifyDebts`.

## A5. Pengeluaran bersama: rata, persen, nominal
- [x] `app/group/new-expense.tsx`: judul, jumlah, pembayar (default: diri sendiri), peserta (centang), pilihan metode (Chip: Rata, Persen, Nominal, Per item).
  Chip **Per item** baru ditambahkan di A6 bersama formnya.
- [x] Rata: `splitEqual(total, memberIds, payerId)`. Persen: `splitPercent`. Nominal: `splitExact`. Tampilkan hasil porsi per orang
  secara langsung sebelum simpan; tombol Simpan nonaktif sampai input valid (persen berjumlah 100, nominal sama dengan total).
- [x] Tangkap error validasi dari `split.ts` dan tampilkan sebagai teks, bukan crash.

## A5a. Hapus pengeluaran bersama dan batalkan pelunasan
- [x] Hapus pengeluaran bersama: ketuk pengeluaran di detail grup, lalu konfirmasi di dalam halaman (sama seperti tab Transaksi;
  `Alert` tidak tampil di web). Pakai `useDeleteSharedExpense` (soft delete). Hanya pembuat pengeluaran (`created_by`) atau pemilik grup
  (`canDeleteExpense`); anggota lain melihat penjelasannya. Database menegakkan aturan yang sama lewat 0004. Saldo ikut berubah karena view mengabaikan yang terhapus, dan anggota lain melihatnya realtime (event UPDATE
  tersaring `group_id`).
- [x] Migrasi `supabase/migrations/0004_group_permissions.sql` (diminta pengguna: kunci juga di database). Idempoten.
  - Pengeluaran bersama: baca dan catat baru tetap untuk semua anggota (pencatat wajib diri sendiri); ubah/hapus hanya pencatat
    (`created_by`) atau pembuat grup. Porsi, item, dan penugasan item ikut aturan pengeluarannya, termasuk saat menambah baris.
    `create_shared_expense` tetap jalan karena pemanggilnya pencatat.
  - Pelunasan: kolom `deleted_at` dan `created_by` (otomatis dari sesi; baris lama null). Membatalkan (mengisi `deleted_at`) hanya
    untuk pencatat, pihak yang terlibat, atau pembuat grup. Hapus permanen ditolak dan kolom lain tidak bisa diubah (hak kolom).
    Alasan soft delete: menurut dokumentasi Supabase Realtime, RLS tidak berlaku untuk event DELETE, sedangkan UPDATE tetap tersaring
    RLS dan filter `group_id`.
  - View `group_member_balances` menyaring pelunasan yang dibatalkan.
  - Diuji di Postgres 14 lokal (tanpa opsi `security_invoker`): dijalankan dua kali tanpa error; 41 skenario lulus, termasuk anggota
    lain dan bukan anggota ditolak.
  - Nomor 0004 mengikuti urutan; migrasi fase B, C, D digeser satu nomor.
- [x] **[BERHENTI: pengguna]** Jalankan `0004_group_permissions.sql` di SQL Editor, lalu konfirmasi. (Sudah dijalankan pengguna.)
- [x] Batalkan pelunasan: `deleted_at` dan `created_by` di tipe `Settlement`; `useSettlements` (menyaring `deleted_at is null`, terbaru
  dulu) dan `useCancelSettlement` (soft delete). Riwayat pelunasan di kartu Saldo: ketuk pelunasan, lalu konfirmasi di dalam halaman
  ("Ya, batalkan"/"Tidak"). Hanya pencatat, pihak yang terlibat, atau pembuat grup (`canCancelSettlement`, sama dengan kebijakan 0004);
  anggota lain melihat penjelasannya.

## A6. Pengeluaran bersama: per item
- [x] Bagian dari `app/group/new-expense.tsx` (chip **Per item**): daftar item (nama, harga per baris struk), tiap item punya Chip anggota
  (tombol cepat "Semua"), field pajak, service, diskon. Pratinjau lewat `computeSplit` (memakai `splitByItems`) beserta total tagihan.
  Pemetaan form: `byItemInputFromForm`. Belum ada bobot per orang (tiap penanggung berbobot 1) dan jumlah barang (harga = total baris).
- [x] Simpan lewat `buildSharedExpenseArgs`: `p_total = grandTotal`, `p_items`, `p_splits`, `p_method = 'by_item'`.
- [x] Item tanpa nama, tanpa harga, atau tanpa penanggung tidak bisa disimpan (pesan jelas, tombol Simpan nonaktif).
- [x] (Diminta pengguna) `splitByItems` membulatkan sekali per orang: porsi dihitung pecahan persis, lalu sisa rupiah ke sisa bagi
  terbesar (bila seri, pembayar dulu), bukan per item, agar selisih pembulatan tidak menumpuk.

## A7. Uji dan dokumentasi
- [x] Tambah unit test untuk fungsi pembantu baru yang murni (mis. pemetaan input form → `p_items`/`p_splits`, validasi jumlah).
- [x] Perbarui README (status, cara uji dua akun) dan centang kotak di dokumen ini.
- [x] **[BERHENTI: pengguna]** Uji manual dengan dua akun (buka dua profil browser): A buat grup dan bagikan kode, B bergabung, A tambah pengeluaran per item
  dengan pajak, B melihatnya **tanpa refresh**, saldo keduanya berjumlah 0, B tandai lunas, saldo jadi 0. Akun C (bukan anggota) tidak bisa melihat grup itu.

## A8. Opsional: porsi pribadi
Dilewati atas keputusan pengguna (2026-10-14); bisa dikerjakan nanti.
- [ ] Opsi "Catat porsi saya sebagai pengeluaran pribadi" saat menyimpan pengeluaran bersama: buat `transactions` dengan `shared_expense_id`,
  `amount` = porsi pengguna, `client_id` baru, kategori dipilih pengguna. Jika pengeluaran dihapus, transaksi pribadi ikut di-soft-delete.

## A9. Pengerasan patungan
Hasil review: aturan uang patungan hanya dijaga aplikasi dan fungsi, sementara tabelnya masih bisa ditulis langsung lewat API.

Bagian 1: migrasi `supabase/migrations/0006_group_hardening.sql` (idempoten).
- [x] Pengeluaran bersama hanya lewat rpc: insert/update/delete ke `shared_expenses`, `expense_splits`, `shared_expense_items`,
  `item_assignments` dicabut dari anon dan authenticated; tersisa `update (deleted_at)` pada `shared_expenses` (siapa yang boleh tetap
  diatur kebijakan 0004). `shared_expenses.client_id` unik. `create_shared_expense` kini 13 parameter (`p_client_id uuid default null`,
  security definer): validasi lama + uang bulat, porsi >= 0, pajak/service/diskon >= 0, harga > 0, bobot > 0, peserta tidak dobel,
  struk milik pemanggil, `created_by = auth.uid()`; client_id yang sama mengembalikan id lama (juga saat dua kiriman bersamaan).
  Kode error baru: `invalid_amount`, `invalid_price`, `invalid_weight`, `duplicate_member`, `invalid_receipt`, `invalid_client_id`.
- [x] Pelunasan lewat `record_settlement(p_group_id, p_from, p_to, p_amount, p_client_id)` (security definer): anggota, pihak yang terlibat
  atau keduanya tamu (`not_involved`), jumlah bulat > 0, `pg_advisory_xact_lock` per grup, lalu ditolak `already_settled` bila melebihi
  `least(-saldo_pengirim, saldo_penerima)`. Insert langsung ke `settlements` dicabut; `settlements.client_id` unik.
- [x] Anggota: `create_group` jadi security definer; kebijakan "owner manage members" dihapus; tamu hanya `user_id null`,
  `role = 'member'`, nama 1–40 huruf, oleh anggota grup.
- [x] `is_group_member`, `is_group_owner`, `can_edit_shared_expense`, `can_cancel_settlement`: eksekusi hanya untuk authenticated.
- [x] Uji: Postgres 14 lokal (tanpa `security_invoker`), 0006 dua kali tanpa error, `supabase/tests/group_hardening.sql` 40 skenario lulus;
  skrip terbukti melaporkan GAGAL bila harapan diubah, dan data uji selalu dibatalkan. Uji bersamaan: dua sesi mencatat pelunasan yang
  sama, sesi kedua menunggu kunci lalu ditolak `already_settled` (hanya satu baris). Skrip uji adalah satu blok DO yang selalu diakhiri
  error berisi ringkasan (setara ROLLBACK, dan pesannya terlihat di SQL Editor, yang hanya menampilkan hasil pernyataan terakhir).
- [x] Nomor migrasi Fase C dan D digeser: C1 `0007_offline.sql`, D1 `0008_insights.sql` (kemudian digeser lagi oleh A10: `0008`, `0009`).
- [x] **[BERHENTI: pengguna]** Jalankan `0006_group_hardening.sql` (setelah `0005`) di SQL Editor, lalu tempel dan jalankan
  `supabase/tests/group_hardening.sql`; hasil yang diharapkan: pesan "LULUS: semua 40 skenario ...". Sampai klien (b) selesai,
  **Tandai lunas** gagal karena insert langsung ke `settlements` sudah dicabut; segera balas "sudah".

Bagian 2: klien.
- [x] a. (setelah 0006) `useCreateSharedExpense` mengirim `p_client_id`, dibuat saat form dibuka (`useState` + `Crypto.randomUUID()`).
- [x] b. (setelah 0006) `useCreateSettlement` memakai rpc `record_settlement` dengan client_id per konfirmasi; `already_settled` →
  "Pelunasan ini sudah dicatat. Saldo dimuat ulang." lalu invalidate grup. Hapus komentar `ponytail` di `GroupCards.tsx`.
- [x] c. `useGroupRealtime`: nama channel unik per mount (`group:<id>:<uuid>`).
- [x] d. `useDeleteSharedExpense` dan `useCancelSettlement`: `.select('id')`; 0 baris → "Anda tidak punya izin atau data sudah berubah.
  Muat ulang lalu coba lagi."
- [x] e. Tautan undangan saat belum masuk: `/login?next=/group/join/<kode>`, kembali ke sana setelah masuk (`safeNext` hanya menerima
  path di dalam aplikasi; diuji).
- [x] f. `group/[id]` dan `group/new-expense` lewat `RequireAuth` (ke login lalu kembali). Setelah simpan pengeluaran:
  `router.canGoBack() ? router.back() : router.replace('/group/<id>')`.
- [x] g. Bagikan di web: bila menu bagikan tidak ada, pesan disalin ke clipboard (`expo-clipboard`) dan muncul "Kode dan tautan disalin.";
  `AbortError` (menu ditutup) diabaikan.
- [x] h. `allocate` (dipakai rata dan persen) memakai sisa terbesar, seri ke pembayar dulu: Rp101 rata bertiga = 34/34/33.
- Tambahan: nama tamu dibatasi 40 huruf juga di aplikasi; pesan untuk kode error baru (dan `not_involved`, `already_settled`) di
  `RPC_MESSAGES`, diuji.

## A10 – Tautkan tamu ke akun
Bug "tamu ganda": tamu yang ditambahkan sebelum orangnya bergabung tetap terpisah dari akunnya, sehingga utang dan porsi menempel di
baris tamu (contoh nyata: grup "bill cafe" punya "fauzan (tamu)" dengan porsi Rp60.000 dan "fauzan" sebagai akun).
- [x] Migrasi `supabase/migrations/0007_claim_guest.sql`: `claim_guest(p_group_id, p_guest_member, p_target_member)` (security definer,
  hanya authenticated). Validasi: pemanggil anggota (`not_member`), baris tamu memang tamu di grup itu dan tujuan adalah akun di grup
  yang sama (`invalid_member`), pemanggil pembuat grup atau pemilik akun tujuan (`not_allowed`). Kunci per grup
  (`pg_advisory_xact_lock`). Semua rujukan dipindah (`shared_expenses.paid_by`, `expense_splits.member_id` dengan porsi dan persen
  dijumlahkan bila bentrok, `item_assignments.member_id` dengan bobot dijumlahkan bila bentrok, `settlements.from_member/to_member`),
  pelunasan tamu↔tujuan menjadi X→X dan di-soft-delete, lalu baris tamu dihapus (satu-satunya hapus permanen; `group_members`
  tidak punya `deleted_at`). Constraint 0001 `from_member <> to_member` diganti `settlements_distinct_members`
  (`from <> to or deleted_at is not null`) agar pelunasan gabungan tetap tersimpan sebagai riwayat.
- [x] Uji `supabase/tests/claim_guest.sql` (pola group_hardening): 19 skenario lulus di Postgres 14 lokal; 0007 dua kali tanpa error;
  `group_hardening.sql` tetap 40/40; skrip terbukti melaporkan GAGAL bila harapan diubah.
- [x] **[BERHENTI: pengguna]** Jalankan `0007_claim_guest.sql` di SQL Editor, lalu tempel dan jalankan `supabase/tests/claim_guest.sql`
  (harapan: "LULUS: semua 19 skenario tautkan tamu ...").
- [x] Klien: `useClaimGuest` di `src/features/groups/api.ts` (invalidate semua query grup, juga saat gagal); `not_allowed` di
  `RPC_MESSAGES` (`invalid_member`, `not_member` sudah ada); `claimTargets` (akun yang boleh dipilih, sama dengan aturan 0007) dan
  `claimGuestMessage` (kalimat konfirmasi) di `logic.ts`, dengan unit test. `useGroupMembers`/`useGroupBalances` kini menerima id kosong
  (query nonaktif) untuk halaman gabung.
- [x] UI: di bagian Anggota, baris tamu punya "Tautkan ke akun" (pembuat grup memilih akun dengan chip) atau "Ini saya" (anggota biasa,
  ke akunnya sendiri). Konfirmasi menyebut utang/piutang tamu dalam rupiah dan akun tujuan, mis. "fauzan (tamu) membayar Anda Rp60.000
  akan pindah ke akun fauzan. Tindakan ini tidak bisa dibatalkan." Setelah bergabung lewat `group/join/[code]`, bila grup punya tamu:
  "Apakah Anda salah satu dari ini?" dengan daftar tamu, konfirmasi yang sama, dan "Bukan saya, lewati". Belum dicek visual dengan data.

## UI1. Identitas visual
Hanya tampilan (tanpa mengubah logika, API, atau migrasi). Arah dan token: `docs/DESIGN.md`.
- [x] `docs/DESIGN.md`: token warna dan kontras terukur, tipografi, wireframe Beranda dan detail grup, prinsip, tinjauan diri.
- [x] Warna (`src/constants/theme.ts`): kertas `#F4F7F6`, Tinta, garis, tosca hanya untuk satu progres per layar dan cincin fokus,
  garis tegas >= 3:1 untuk tepi komponen; mode gelap dari Tinta. Tombol utama Tinta.
- [x] Tipografi: Poppins (judul, angka besar) dan Inter (isi) lewat `expo-font` + `@expo-google-fonts/*`; render ditahan sampai font
  siap (maks. 3 detik, lalu font sistem). Skala 44/28/18/15/13, angka tabular.
- [x] Komponen dasar (`src/components/ui.tsx`): `Display`, `Heading`, `Section`, `Row` baru; Card (hero 24, biasa 16), Button/Input 12,
  Chip pil, tanpa bayangan; cincin fokus di web; ProgressBar beranimasi sekali (hormati "kurangi gerakan").
- [x] Logo: `src/components/BrandMark.tsx` (PNG, bukan SVG) di header Beranda dan login. Mode gelap memakai versi putih karena belum ada
  PNG lockup berwarna untuk latar gelap. Ikon web: `public/index.html` + salinan berkas dari `assets/brand/web` (head-snippet);
  `web.favicon` di `app.json` dihapus agar Expo tidak membuat favicon sendiri.
- [x] Ikon tab Feather (`@expo/vector-icons`).
- [x] Layar: login, Beranda (hero sisa budget), daftar grup (baris bergaris), detail grup (hero saldo Anda, bagian datar, meta terpisah
  baris). Layar lain ikut komponen dasar.
- [x] Dicek di Chrome headless: login terang dan gelap pada 360 px dan 1280 px, cincin fokus input dan tombol terlihat. Beranda dan
  detail grup belum dicek visual (perlu masuk ke Supabase pengguna).

## UI2. Responsif dan karakter
Hanya tampilan. Masalah dari tangkapan layar web 2000 px: tab bawah membentang penuh, logo terpisah dari isi, dua tombol penuh
bertumpuk, tepi kiri teks hero tidak sejajar, layar terasa monokrom.
- [x] Breakpoint `useBreakpoint` (compact < 640, medium 640–1023, expanded >= 1024; nilai di `theme.ts`). `Screen`: penuh /
  600 di tengah / rata kiri di samping sidebar (600, atau 1040 untuk layar dua kolom).
- [x] Navigasi expanded: `tabBarPosition: 'left'` + `tabBar` kustom (`src/components/Sidebar.tsx`): logo di atas, menu ikon Feather
  + label, aktif = Tinta tebal + penanda tosca di sisi. Header logo layar penuh dihapus; di compact/medium logo kecil di kolom isi
  Beranda, sejajar tepi kiri teks. Header "Patungan" disembunyikan di expanded (judul sudah ada di isi).
- [x] Dua kolom (`Columns`) di expanded: Beranda (kiri hero lengket, kanan dompet/bulan ini/pengeluaran terbesar/budget), detail grup
  (kiri saldo Anda + Tambah pengeluaran, kanan pelunasan, pengeluaran, anggota, undang), daftar grup (kiri pengantar + tombol, kanan daftar).
- [x] `HeroCard` berbentuk balon chat (radius 24 + ekor persegi berputar di kiri bawah, warna kartu, tanpa bayangan).
- [x] Inset kiri teks hero = inset bagian di bawahnya (`spacing.inset` 20). Hero Beranda: "Catat transaksi" (utama, lebar fleksibel) +
  "Atur budget" (tombol teks tanpa garis tepi) sebaris, muat di 360 px; aksi "Kelola" di bagian budget dihapus (sudah di hero).
- [x] `Money`: "Rp" ~55% ukuran, bobot lebih ringan, sejajar baseline, digit tabular; dipakai di hero Beranda dan detail grup.
- [x] Kuning Koin: titik di ujung progres budget, atau di dekat ekor balon bila tanpa progres. Tidak ada warna baru.
- [x] Umpan balik tekan (opacity + skala 0,98, 100 ms di web) di Button, Chip, dan baris daftar (`Tappable`); hormati "kurangi gerakan".
- [ ] Logo mode gelap berwarna: `assets/brand/png/kantongin-horizontal-reversed-1200.png` belum ada; BrandMark tetap memakai versi putih
  di latar gelap. Tertunda sampai berkas PNG itu dibuat dari `logo/kantongin-horizontal-reversed.svg`.
- [x] Dicek di Chrome headless dengan sesi palsu dan jaringan ke Supabase diblokir (data kosong): Beranda 360/768/1280/2000 terang dan
  gelap, daftar grup 360 dan 1280, cincin fokus menu sidebar. Detail grup belum dicek visual (perlu data grup asli).

## UI3. Layar di luar sidebar dan layar Budget
Hanya tampilan. Akar masalah: `Screen` di expanded selalu rata kiri, padahal layar di luar `(tabs)` tidak punya sidebar.
- [x] `ShellContext` (default false; true dari `app/(tabs)/_layout.tsx` hanya saat sidebar tampil). `Screen`: dalam shell + expanded =
  rata kiri; lainnya di tengah (form 560, login/gabung 440 lewat `maxWidth`, 1040 bila `wide`).
- [x] Budget (`app/(tabs)/budget.tsx`) dan detail grup (`app/(tabs)/group/[id].tsx`) pindah ke `(tabs)` sebagai layar tersembunyi
  (`href: null`); URL tetap `/budget` dan `/group/<id>`. (SDK 58: diganti stack di dalam tab `(home)` dan `(groups)`, lihat AGENTS.md.) Sidebar menandai menu induk (Beranda, Patungan). Tombol kembali di header
  compact/medium (`HeaderBack`, tanpa riwayat ke `/` atau `/groups`); di expanded header disembunyikan dan judul ada di isi.
  `backBehavior="history"`. Entri Stack lama dihapus. Tautan undangan `/group/join/<kode>`, `/group/new-expense`, dan `router.push`
  ke `/budget` serta `/group/<id>` tetap. Belum masuk di dalam shell kini diarahkan ke `/login?next=<halaman>`.
- [x] Form (`FormScreen`): kolom 560 di tengah, jarak atas lega; di web judul H1 + tombol Tutup di isi (header modal disembunyikan),
  Escape menutup, Enter menyimpan; `FieldRow` menyusun Toko + Catatan dan Pajak + Service + Diskon sebaris di >= 640. Emoji peringatan
  budget di form dihapus (warna dan kalimat sudah cukup).
- [x] Login dan gabung grup: kolom 440 di tengah, logo di atas; header gabung grup disembunyikan (judul di isi).
- [x] Layar Budget: `Screen wide` + `Columns`; hero "Total budget bulan ini" (`Money`, progres utama beranimasi, status, "Salin budget
  {bulan lalu}" bila berlaku); keterangan 80% di bawah hero; bagian "Sudah diatur" dan "Belum diatur" tanpa kartu per baris
  (`Tappable`); `BudgetBar` kini nama + `Money` terpakai, bar 4 px, status dan "dari Rp…" 13 px; pengedit inline (sebaris di >= 640,
  Enter/Escape, autoFocus, "Hapus budget" dengan konfirmasi di halaman); rangka `Placeholder` saat memuat.
- [x] Dicek di Chrome headless (sesi palsu, jaringan ke Supabase diblokir) pada 360/768/1280/2000, terang dan gelap sebagian:
  Budget, Catat transaksi, Pengeluaran bersama (keadaan galat), detail grup (keadaan memuat), gabung grup, login. Di 1280/2000 form
  dan login di tengah, sidebar tampil di Budget dan detail grup. Daftar Budget berisi data dan detail grup berisi data belum dicek visual.

**Kriteria selesai Fase A**: seluruh alur di A7 lolos; `npm run typecheck`, `npm test`, dan export web bersih; tidak ada insert langsung ke
`group_members` selain lewat fungsi/kebijakan di atas; semua uang bulat dan melewati `fromDb`.

---

# Fase UI4: Desain "kartun tegas"

**Tujuan**: semua layar memakai gaya baru dari contoh desain pengguna: kartu warna cerah, garis tepi tinta tebal, bayangan keras
bergeser ke kanan bawah, sudut membulat besar, tab bawah dengan pil kuning. Aturan lengkap ada di `docs/DESIGN.md`. Contoh desain
dari pengguna ada di `docs/design-ref/contoh-1-*.jpg` dan `contoh-2-*.jpg`. Beranda yang sudah jadi ada di
`docs/design-ref/kantongin-beranda-hp.png`. **Lihat ketiga gambar itu sebelum mulai.**

**Aturan fase ini**
- Tiru **gaya** contohnya, bukan isinya. Logo, nama, dan teks tetap Kantongin. Jangan menyalin merek atau ikon dari contoh, dan
  logo tidak diberi garis tepi atau bayangan (`assets/brand/BRAND.md`).
- Pakai komponen yang sudah ada di `src/components/ui.tsx`: `Card` (prop `color`), `HeroCard`, `Section`, `Tile`, `IconBadge`, `Pill`,
  `Button` (`primary`/`ghost`/`text`), `Chip`, `Input`, `ProgressBar`, `surface()`, `hardShadow()`. Warna diambil dari `useTheme()`
  (`yellow`, `aqua`, `mint`, `sky`, `peach`, `heroBg`, `onTile`, ...). **Jangan menulis kode warna hex di layar.** Bila butuh
  komponen baru yang dipakai di dua layar atau lebih, taruh di `ui.tsx`.
- Teks di atas kartu berwarna selalu `t.onTile` (juga di mode gelap); teks putih hanya di atas `heroBg`.
- Tidak boleh ada perubahan logika data, API, atau SQL. Ini fase tampilan saja. Hitungan baru (pengelompokan, ringkasan) ditaruh
  sebagai fungsi murni di `logic.ts` atau `src/lib/` dan diberi unit test.
- Setiap langkah: cek di web pada lebar 390 dan 1280, mode terang dan gelap (`npx expo start -c`, tekan w). Pastikan tidak ada angka
  terpotong atau teks bertumpuk.
- Catatan dari pengguna: `node_modules` diinstal di Mac. Bila `npm test` gagal dengan "Cannot find native binding", itu karena
  binary platform lain, bukan bug kode.

## UI4-1. Fondasi dan Beranda (selesai)
- [x] Token di `theme.ts` (`outline`, `shadow`, warna kartu, `strokeWidth`, radius baru, Poppins 700), komponen di `ui.tsx` diperbarui.
- [x] Tab bawah `src/components/TabBar.tsx` (pil kuning), sidebar memakai pil yang sama.
- [x] Beranda: kartu sapaan (`greetingFor`, `firstName`, `formatDateLong` + test), kartu sisa budget, 2 × 2 `Tile`, `Section`.

## UI4-2. Transaksi (`app/(tabs)/transactions.tsx`)
- [x] Kelompokkan per tanggal ("Hari ini", "Kemarin", lalu "Senin, 23 November"). Pengelompokan berupa fungsi murni + test.
  Tiap kelompok = judul kecil + satu `Card` putih berisi baris-baris dengan pemisah garis tipis (`t.border`).
- [x] Baris: `IconBadge` kategori di kiri (latar `mint` untuk pemasukan, `peach` untuk pengeluaran; ikon Feather dipetakan dari nama
  kategori, cadangan `tag`), nama kategori + catatan/dompet di bawahnya, jumlah di kanan (pemasukan `t.income` dengan "+").
- [x] Di atas daftar: dua `Tile` kecil sebaris (Pemasukan mint, Pengeluaran kuning) untuk bulan ini, dan chip filter Semua /
  Pengeluaran / Pemasukan (filter di sisi aplikasi).
- [x] Konfirmasi hapus tetap di dalam halaman (bukan `Alert`), tampil di dalam kartu baris itu.
- [x] Layar kosong: `Card` warna `mint` + kalimat ajakan + tombol Catat transaksi.

## UI4-3. Patungan: daftar grup (`app/(tabs)/(groups)/groups.tsx`)
- [x] Tiap grup = `Card` bertepi tebal yang bisa diketuk. Di kiri, kotak inisial grup (warna bergilir `yellow`/`aqua`/`sky`/`mint`
  berdasarkan urutan, bukan acak). Di kanan, nama grup, jumlah anggota, dan `Pill` saldo Anda di grup itu (bila datanya sudah ada
  di query; jangan menambah query baru di fase ini).
- [x] Kartu ajakan di atas: `Card` warna `sky` dengan judul "Bagi tagihan bareng teman", tombol Buat grup (primary) dan
  Gabung dengan kode (ghost). Form buat/gabung tetap seperti sekarang, hanya ikut komponen baru.
- [x] Sisa UI4-3: jumlah anggota dan `Pill` saldo Anda per grup, tanpa migrasi. **Pengecualian khusus** dari aturan "tanpa perubahan
  API/query baru" fase ini, atas keputusan pengguna (2026-11-25): `useGroups` memuat `group_members(count)` (`memberCount`);
  `useMyGroupBalances` memuat saldo semua grup dengan dua query; label dan warna di `balancePill` (+ test). Realtime dan mutasi grup
  memuat ulang keduanya (`refreshGroup`); daftar grup juga memuat ulang setiap kali mendapat fokus (`useFocusEffect`).

## UI4-4. Detail grup (`app/(tabs)/(groups)/group/[id].tsx`, `src/features/groups/GroupCards.tsx`)
- [x] `BalanceHero`: latar berwarna sesuai saldo: `mint` bila akan menerima, `peach` bila harus membayar, `sky` bila lunas. Teks `onTile`.
- [x] Saran pelunasan: tiap transfer satu baris di dalam `Section`, "A membayar B" + jumlah besar + tombol Tandai lunas (ghost, kecil).
- [x] Anggota: avatar bulat berinisial (warna bergilir seperti UI4-3) + nama; tamu diberi `Pill` "Tamu".
- [x] Undang teman: kode undangan besar di `Card` warna `yellow` + tombol Bagikan.

## UI4-5. Budget (`app/(tabs)/(home)/budget.tsx`)
- [x] Baris kategori "Sudah diatur" menjadi kartu kecil per kategori: nama, jumlah terpakai, `ProgressBar` 12 px, status. Latar kartu
  `peach` bila terlampaui, putih bila tidak. Pengedit tetap terbuka di bawah baris terpilih.
- [x] "Belum diatur" tetap daftar ringkas di satu `Section`, dengan tombol teks Atur.

## UI4-6. Form (`app/transaction/new.tsx`, `app/group/new-expense.tsx`, `src/components/FormScreen.tsx`)
- [x] Pilihan Pengeluaran/Pemasukan menjadi segmen besar dua tombol (yang terpilih: kuning bertepi tebal), bukan chip kecil.
- [x] Isian jumlah dibuat besar (Poppins 700, 32 px) di dalam `Card` putih, dengan "Rp" kecil di depannya.
- [x] Dompet dan kategori tetap `Chip`. Tombol Simpan `primary` lebar penuh di bawah. Pratinjau porsi patungan tampil di `Card` `mint`.

## UI4-7. Login, gabung grup, Pengaturan, Insight
- [x] Login (`app/(auth)/login.tsx`): latar `bg`, logo lockup di atas, form di dalam `HeroCard`, pilihan Masuk/Daftar sebagai segmen
  seperti UI4-6.
- [x] Gabung grup (`app/group/join/[code].tsx`): kartu `yellow` berisi kode, lalu tombol Gabung.
- [x] Pengaturan: kartu profil (`IconBadge` user + nama + email) dan daftar menu di `Section`; Keluar = tombol ghost dengan teks merah.
- [x] Insight: layar "segera hadir" berupa `Card` `sky` dengan `IconBadge` `bar-chart-2` dan satu kalimat.

## UI4-8. Pemeriksaan akhir
- [x] Cari sisa gaya lama: `hairlineWidth` sebagai tepi kartu, `borderWidth: 1` pada komponen, warna hex di `app/`. Ganti dengan token.
- [x] Kontras: teks `muted` di atas kartu berwarna diganti `onTileMuted`. Cincin fokus terlihat di semua tombol dan chip.
- [x] Perbarui `docs/DESIGN.md` (bagian layar dan "Belum") dan README "Status", lalu centang kotak di fase ini.
- [x] **[BERHENTI: pengguna]** Minta pengguna mengecek di HP (Expo Go) mode terang dan gelap: bayangan kartu tampil di Android dan
  iOS, tab bawah tidak tertutup gestur bar, tidak ada angka terpotong. Tunggu konfirmasi.

---

# Fase B: Scan struk

**Tujuan**: foto struk → Edge Function memanggil model AI yang bisa membaca gambar → form review terisi → pengguna koreksi dan konfirmasi → transaksi tersimpan.
Target dari PRD: minimal 80% struk disimpan dengan koreksi paling banyak 2 field; waktu foto sampai form terisi (persentil 90) di bawah 8 detik; batas harian 10 scan/pengguna.

**Keputusan desain**
- Kunci API **hanya** di Edge Function (secret). Aplikasi tidak pernah memanggil API model langsung.
- Hasil model **tidak pernah disimpan sebagai transaksi otomatis**. Selalu lewat layar review (aturan 3 di `AGENTS.md`).
- **Penyedia model: Google Gemini API, paket gratis** (keputusan pengguna 2026-11-25: tanpa biaya API tambahan, tidak memakai Claude
  API). Paket gratis Gemini tidak butuh kartu, tapi batasnya per proyek Google (per menit dan per hari, reset tengah malam waktu
  Pasifik) dan model bisa berganti. Panggilan model dibungkus di **satu berkas** `supabase/functions/_shared/ai.ts`
  (`extractReceipt(image, mime, prompt, schema)`), agar ganti penyedia atau naik ke paket berbayar cukup mengubah berkas itu dan secret.
- Keluaran terstruktur: mode JSON Gemini (`generationConfig.responseMimeType = "application/json"` + skema respons), lalu **selalu**
  divalidasi lagi dengan Zod. Agen wajib memeriksa nama field skema dan endpoint di dokumentasi resmi `ai.google.dev/gemini-api/docs`
  saat mengerjakan B2, karena API ini sering berubah.
- Model dibaca dari secret `GEMINI_MODEL`, bawaan **`gemini-3.5-flash-lite`** (diputuskan 2026-11-26). Pilihan awal `gemini-3.8-flash`
  ditinggalkan: lewat API paket gratis model itu membalas 503 atau timeout 60 detik, padahal di AI Studio foto yang sama selesai
  sekitar 3 detik. `scripts/gemini-probe.mjs` membuktikan masalahnya di model/jalur gratis, bukan di isi permintaan.
  Sebelum mengganti `GEMINI_MODEL` (misalnya karena akurasi di uji B8 di bawah target), periksa model baru dengan skrip itu:
  ```bash
  read -s "GEMINI_API_KEY?Key Gemini: " && GEMINI_API_KEY=$GEMINI_API_KEY GEMINI_MODEL=<model> node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/gemini-probe.mjs <foto.jpg>; unset GEMINI_API_KEY
  ```
  Model layak bila varian E (persis permintaan fungsi) `status=200`, `parseReceipt=lolos`, dan jauh di bawah 60 detik. Skrip hanya
  mencetak nama varian, status, durasi, dan hasil validasi (tanpa key atau isi struk). Pastikan juga `thinkingLevel` `LOW` didukung model itu.
- Gemini 500/502/503/504 diulang sekali otomatis (jeda 2 detik); bila tetap gagal diperlakukan seperti 429: `refund_scan`, balas 503
  `ai_busy`, status struk tetap `processing`. 429 tidak diulang.
- **Privasi:** di paket gratis, Google boleh memakai isi permintaan (termasuk foto struk) untuk memperbaiki produknya; di paket berbayar
  tidak. Untuk pengembangan dan uji pribadi ini diterima pengguna. **Sebelum beta (Fase R)** pengguna memutuskan: tetap gratis dan
  menyebutkannya jelas di kebijakan privasi (R3) dan di layar scan, atau naik ke paket berbayar. Jangan kirim data selain gambar struk
  dan daftar nama kategori (tanpa nama, email, atau saldo pengguna).
- Batas gratis bisa habis lebih dulu dari kuota `consume_scan`. Error 429 dari Gemini → `refund_scan` lalu balas 503
  `{ error: "ai_busy" }`; aplikasi menampilkan "Layanan scan sedang penuh, coba lagi nanti atau isi manual".
- Struk Indonesia: pemisah ribuan titik (`15.000`), ada PPN (11% atau 12%), service charge, baris "pembulatan", item bisa dua baris
  (nama lalu qty × harga). Semua uang keluar sebagai **bilangan bulat rupiah**.

## B0. Yang harus disiapkan pengguna (agen hanya menjelaskan)
- [ ] **[BERHENTI: pengguna]** Buat API key gratis di Google AI Studio (`aistudio.google.com` → Get API key; login akun Google, tanpa
  kartu, **jangan** menautkan akun penagihan agar tetap di paket gratis). Catat juga ID model Flash/Flash-Lite yang tersedia. Jangan tempel
  key ke chat, kode, atau `.env` aplikasi. Key hanya dipakai di langkah B3 sebagai secret Edge Function.
- [ ] **[BERHENTI: pengguna]** `npx supabase login`. `init` dan `link` tidak diperlukan (`supabase/config.jsonc` sudah ada; deploy memakai
  `--project-ref`). Jangan jalankan `supabase db push` (lihat aturan riwayat migrasi di atas).

## B1. Migrasi `supabase/migrations/0005_receipts.sql`
- [x] Bucket privat `receipts` dengan batas 5 MB dan tipe `image/jpeg, image/png, image/webp`, plus kebijakan folder milik sendiri
  (bagian ini dikomentari di `0001`, jadi **belum ada** di database):
  ```sql
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('receipts', 'receipts', false, 5242880, array['image/jpeg','image/png','image/webp'])
  on conflict (id) do nothing;

  drop policy if exists "own receipt files" on storage.objects;
  create policy "own receipt files" on storage.objects for all
    using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text)
    with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
  ```
  Path file: `{user_id}/{receipt_id}.jpg`.
- [x] Kuota harian atomik (hanya bisa dipanggil service role, jadi pengguna tidak bisa memalsukannya). Hari dihitung zona Asia/Jakarta:
  ```sql
  create or replace function public.consume_scan(p_user uuid, p_limit int) returns int
  language sql security definer set search_path = public as $$
    insert into ai_usage (user_id, day, scan_count)
    values (p_user, (now() at time zone 'Asia/Jakarta')::date, 1)
    on conflict (user_id, day) do update set scan_count = ai_usage.scan_count + 1
      where ai_usage.scan_count < p_limit
    returning scan_count;
  $$;
  create or replace function public.refund_scan(p_user uuid) returns void
  language sql security definer set search_path = public as $$
    update ai_usage set scan_count = greatest(scan_count - 1, 0)
    where user_id = p_user and day = (now() at time zone 'Asia/Jakarta')::date;
  $$;
  revoke all on function public.consume_scan(uuid, int) from public, anon, authenticated;
  revoke all on function public.refund_scan(uuid) from public, anon, authenticated;
  ```
  `consume_scan` mengembalikan `null` (tanpa baris) bila batas harian tercapai.
  Penyesuaian di berkas: bucket yang sudah ada disamakan pengaturannya (`on conflict do update`, termasuk dibuat privat); kebijakan
  storage `to authenticated`; `p_limit` 0 berarti scan dimatikan; `grant execute ... to service_role` eksplisit. Diuji di Postgres 14
  lokal dengan tiruan skema storage: dijalankan dua kali tanpa error, 21 skenario lulus (batas ke-11 ditolak, refund, pengguna dan
  anon tidak bisa memanggil fungsi kuota atau mengubah `ai_usage`, file hanya di folder sendiri).
- [x] **[BERHENTI: pengguna]** Pengguna menjalankan SQL ini di SQL Editor, lalu konfirmasi.

## B2. Edge Function `supabase/functions/scan-receipt/index.ts`
Ganti placeholder 501. Tambahkan `supabase/functions/_shared/cors.ts` (header CORS + penanganan `OPTIONS`).
Pakai Deno: `npm:@supabase/supabase-js@2`, `npm:zod`, `jsr:@std/encoding/base64`.

- [x] Alur permintaan `POST { receipt_id }`:
  1. Ambil `Authorization`; buat klien Supabase dengan token pengguna, `auth.getUser()`; gagal → 401.
  2. Baca baris `receipts` lewat klien pengguna (RLS memastikan miliknya); tidak ada → 404; status bukan `processing` → 409.
  3. Panggil `consume_scan(user, limit)` lewat klien service role (limit dari secret `SCAN_DAILY_LIMIT`, default 10). Hasil `null` → 429 dengan
     `{ error: "daily_limit", limit }`.
  4. Unduh gambar dari Storage (service role) dan ubah ke base64 dengan `encodeBase64` (jangan `String.fromCharCode(...bytes)`, bisa meledakkan stack).
  5. Panggil `extractReceipt` dari `_shared/ai.ts`: `POST` ke endpoint `generateContent` Gemini untuk model `GEMINI_MODEL`, key di header
     (bukan di URL, agar tidak tercatat di log), isi: instruksi sistem (prompt di bawah), gambar base64 `image/jpeg` + teks "Ekstrak struk ini.",
     keluaran JSON dengan skema di bawah, tingkat berpikir (thinking level) rendah agar cepat. **Jangan** kirim `temperature`, `top_p`,
     `top_k`, atau `candidate_count`: tidak didukung lagi sejak Gemini 3. Batasi waktu tunggu 25 detik. Format persis: cek dokumentasi resmi (lihat keputusan desain).
  6. Ambil teks JSON dari kandidat pertama, `JSON.parse`, validasi dengan Zod, bulatkan semua uang ke integer, hitung peringatan (lihat B4 `reconcile`).
     Respons diblokir filter keamanan atau tanpa kandidat → perlakukan sebagai gagal baca (langkah 8).
  7. Simpan: `update receipts` (merchant, receipt_date, subtotal, tax, service_charge, discount, total, `raw_result`, status `needs_review`),
     hapus lalu isi ulang `receipt_items`. Cocokkan `suggested_category` ke `categories` (kategori sistem + milik pengguna) berdasarkan nama; tidak cocok → `null`.
  8. Jika langkah 5–7 gagal: `refund_scan`, set `status='failed'` dan `error_message` singkat (tanpa isi gambar), balas 502/422.
  9. Balas `{ receipt_id, status, warnings: string[] }`.
- [x] Skema keluaran (semua uang integer rupiah, `null` bila tidak terbaca; sesuaikan sintaks nullable dengan yang didukung Gemini):
  ```json
  { "type": "object", "required": ["items", "total"], "properties": {
    "merchant": { "type": ["string","null"] },
    "date": { "type": ["string","null"], "description": "YYYY-MM-DD" },
    "items": { "type": "array", "items": { "type": "object", "required": ["name","total_price"], "properties": {
      "name": { "type": "string" }, "quantity": { "type": "number" },
      "unit_price": { "type": ["integer","null"] }, "total_price": { "type": "integer" } } } },
    "subtotal": { "type": ["integer","null"] }, "tax": { "type": ["integer","null"] },
    "service_charge": { "type": ["integer","null"] }, "discount": { "type": ["integer","null"] },
    "rounding": { "type": ["integer","null"] }, "total": { "type": "integer" },
    "suggested_category": { "type": ["string","null"] }, "confidence": { "type": "number", "minimum": 0, "maximum": 1 } } }
  ```
- [x] Prompt sistem (Bahasa Indonesia, singkat): ekstrak hanya yang tercetak di struk; jangan menebak angka; titik adalah pemisah ribuan;
  diskon dan pembulatan dicatat terpisah; `total` adalah jumlah akhir yang dibayar; `suggested_category` dipilih dari daftar nama kategori
  pengeluaran pengguna yang disisipkan di prompt; bila bukan struk, kembalikan `items: []` dan `total: 0`.
- [x] Jangan `console.log` gambar, base64, atau isi respons model. Log cukup berisi receipt_id, status, dan durasi.

Penyesuaian B2 (2026-11-25), belum diuji ke Gemini atau Supabase asli:
- Foto, struk, dan item diakses lewat klien **pengguna** (RLS), bukan service role: pengguna bisa mengubah `image_path` barisnya sendiri,
  jadi unduhan service role akan membuka foto orang lain. Service role hanya untuk kuota.
- Alur kuota ada di `_shared/scan.ts`, logika murni di `_shared/receipt.ts` (termasuk `reconcileReceipt`); dites vitest.
- 503 `ai_busy` membiarkan status `processing`, jadi `receipt_id` yang sama bisa dicoba lagi. Dua permintaan bersamaan: hanya satu yang
  menyimpan, yang lain 409. Skema dikirim sebagai `responseJsonSchema`, `thinkingLevel` `LOW`.
- `warnings`: `no_items`, `total_mismatch`, `no_date`. Dependensi ditulis di `scan-receipt/deno.json`.

## B3. Deploy fungsi
- [x] **[BERHENTI: pengguna]** Jalankan berurutan (agen menuliskan perintah persis dengan ID proyek pengguna, tanpa key):
  ```bash
  npx supabase login
  npx supabase functions deploy scan-receipt --project-ref <ID proyek>
  ```
  Secret `GEMINI_API_KEY`, `GEMINI_MODEL`, `SCAN_DAILY_LIMIT` diisi di Dashboard > Edge Functions > Secrets (tidak masuk riwayat terminal).
  `link` dan `init` tidak diperlukan (`--project-ref`).
  `verify_jwt` sudah `true` di `supabase/config.jsonc`.
- [x] Uji manual di proyek asli (2026-11-26): struk berstatus `processing` → 200, status `needs_review`, sekitar 10 detik dengan
  `gemini-3.5-flash-lite`; panggilan ulang dengan `receipt_id` yang sama → 409 `already_processed`.

## B4. Klien: logika murni dan API
- [x] `src/features/receipts/reconcile.ts` (fungsi dan test sudah ada di `supabase/functions/_shared/receipt.ts`; pindahkan atau pakai ulang, jangan ditulis dua kali): `reconcileReceipt({ items, tax, serviceCharge, discount, rounding, total })` →
  `{ expectedTotal, diff, ok }` dengan `expectedTotal = Σitems + tax + service − discount + rounding`; `ok` bila `|diff| <= toleransi` (default Rp100,
  karena pembulatan struk). Sertakan test untuk struk pas, selisih kecil, selisih besar, dan nilai `null`.
- [x] `src/features/receipts/prepare.ts`: kecilkan gambar dengan `expo-image-manipulator` (lebar 1200 px, JPEG 0.7); target di bawah 1,5 MB.
- [x] `src/features/receipts/api.ts`: `useScanReceipt()` → buat `receipt_id` (`Crypto.randomUUID()`), unggah ke `receipts/{user_id}/{receipt_id}.jpg`
  (di React Native, ubah URI → `ArrayBuffer` dengan `fetch(uri).then(r => r.arrayBuffer())`; periksa dokumentasi Expo SDK 58 bila API berubah),
  insert baris `receipts` status `processing`, panggil `supabase.functions.invoke('scan-receipt', { body: { receipt_id } })`;
  petakan 429 → "Batas scan hari ini tercapai", 422/502 → "Struk tidak terbaca, isi manual atau foto ulang". Tambah `useReceipt(id)` dan `useConfirmReceipt()`.

## B5. Layar kamera dan review
- [x] `app/scan/camera.tsx`: `expo-camera` (izin kamera dengan pesan jelas) + tombol **Pilih dari galeri** (`expo-image-picker`). Di web, pakai image picker saja.
- [x] `app/scan/review.tsx`: form terisi dari hasil scan: toko, tanggal, daftar item (bisa ubah/hapus/tambah), pajak, service, diskon, total, kategori, dompet.
  Tampilkan `reconcileReceipt`: bila tidak cocok, banner kuning "Total tidak sama dengan jumlah item + pajak, periksa lagi". Tampilkan foto struk (URL bertanda tangan sementara).
- [x] Tombol masuk: **Scan struk** di Beranda dan di form `transaction/new`. Daftarkan layar baru di `app/_layout.tsx`.

Catatan B4/B5 (2026-11-26), belum dicoba di HP:
- `reconcileReceipt` hanya ada di `supabase/functions/_shared/reconcile.ts` (tanpa impor apa pun, aman untuk Deno dan Metro).
  `receipt.ts` (Edge Function) dan `src/features/receipts/reconcile.ts` (aplikasi) mengekspor ulang berkas itu, jadi rumusnya satu.
  Toleransi Rp100. Bila nanti deploy fungsi tidak membawa berkas `_shared`, hal itu sudah terjadi juga untuk `ai.ts` dan `receipt.ts`.
- Pemetaan balasan di `src/features/receipts/logic.ts` (`scanErrorMessage`, dites): 409 dianggap berhasil (struk sudah dibaca, buka layar periksa).
- Foto hanya dikecilkan bila lebih lebar dari 1200 px (tidak diperbesar), lalu JPEG 0,7. Ukuran < 1,5 MB belum diukur di HP.
- `useConfirmReceipt()` belum dibuat: termasuk B6. Tombol "Simpan sebagai transaksi" di layar periksa sengaja nonaktif.
- Pembulatan diisi dari `raw_result.rounding` (kolomnya tidak ada di tabel `receipts`); kategori dari item pertama yang punya kategori.
- Isian di layar periksa belum disimpan ke database; disimpan bersama transaksi di B6.

## B6. Konfirmasi menjadi transaksi
- [x] Konfirmasi membuat **satu** transaksi: `amount = total` (angka yang sudah dikoreksi pengguna), `merchant`, `occurred_at` dari tanggal struk, `receipt_id`,
  `client_id` baru; set `receipts.status = 'confirmed'`. Dua kali tekan tidak boleh menggandakan (nonaktifkan tombol saat proses + `client_id`).
- [x] Struk yang `failed` atau ditinggalkan tetap bisa dibuka lagi dari riwayat atau dihapus (hapus juga fotonya dari Storage).
- [ ] **[BERHENTI: pengguna]** Uji di iPhone lewat Expo Go dan cek datanya di Supabase (langkah ada di ringkasan sesi B6), lalu konfirmasi.

Catatan B6 (2026-11-29), tanpa migrasi baru, belum dicoba di HP:
- Isian layar periksa disimpan otomatis 0,8 detik setelah ketikan terakhir dan saat layar ditutup (lewat klien pengguna, RLS):
  kolom `receipts` (toko, tanggal, subtotal = jumlah item, pajak, service, diskon, total) dan `receipt_items` (upsert per id, baris yang
  dihapus di form ikut dihapus). Tanggal yang belum lengkap tidak menimpa tanggal tersimpan.
- Pembulatan, kategori, dan dompet tidak punya kolom. Dipilih `raw_result.draft = { rounding, category_id, wallet_id }`; kunci lain di
  `raw_result` (hasil model) tidak diubah, jadi B8 tetap bisa membandingkan hasil model dengan koreksi pengguna. Alternatifnya migrasi
  `0008` (kolom `rounding`, `category_id`, `wallet_id` di `receipts`): lebih rapi dan punya foreign key, tapi menggeser nomor Fase C/D
  dan B6 harus menunggu SQL dijalankan. Bisa dipindah ke kolom nanti bila dibutuhkan kueri/laporan.
- Simpan sebagai transaksi (`useConfirmReceipt`): simpan isian, cek belum ada transaksi dengan `receipt_id` ini, insert dengan
  `client_id` (dibuat sekali per layar; galat `23505` = sudah tersimpan), lalu status `confirmed`. Tombol dikunci selama proses.
  Tidak atomik di database; urutan ini aman diulang bila putus di tengah. Tanggal struk jadi jam 12.00 lokal; hari ini atau kosong = sekarang.
- Struk belum jadi transaksi (`needs_review`, `failed`, `processing`) tampil di Beranda, `Section` "Struk belum disimpan" (hanya bila ada,
  maks. 20). Ketuk membuka layar periksa; di sana ada Simpan sebagai transaksi dan Hapus struk (konfirmasi di halaman). Hapus: foto di
  Storage dulu, lalu baris `receipts` (item ikut terhapus). Struk `confirmed` tidak bisa dihapus dari aplikasi.
- Logika murni dan test di `src/features/receipts/logic.ts` (`receiptDraftUpdate`, `receiptDraftExtras`, `receiptTransaction`, `isDuplicateInsert`).

## B7. Opsional: pecah per kategori dan hubungan ke patungan
- [ ] Pecah per kategori: jika item punya kategori berbeda, buat beberapa transaksi; bagi pajak/service/diskon proporsional dengan `allocate` dari `split.ts`
  (jumlah semua transaksi harus sama persis dengan total).
- [ ] **Setelah Fase A**: tombol **Bagi dengan teman** di review membuka `app/group/new-expense` mode per item, terisi item, pajak, service, diskon, dan `receipt_id`.

## B8. Evaluasi akurasi
- [ ] **[BERHENTI: pengguna]** Pengguna memotret minimal 30 struk nyata (variasi: minimarket, restoran dengan service, struk kusam, struk panjang).
- [ ] Buat `docs/scan-eval.md`: tabel per struk (toko, jumlah field yang dikoreksi, total cocok ya/tidak, durasi). Hitung persentase yang
  disimpan dengan koreksi ≤ 2 field dan persentil 90 durasi. Bila di bawah target, coba model yang lebih kuat atau perbaiki prompt, lalu ukur ulang.
  - [x] Alat hitung (2026-11-29): `scripts/scan-eval.sql` (satu `select`, hanya membaca, jalan di SQL Editor) membandingkan `raw_result`
    dengan kolom `receipts`, `receipt_items`, dan `raw_result.draft` untuk struk `confirmed`, lalu mencetak ringkasan dan tabel
    Markdown untuk `docs/scan-eval.md` (definisi field di sana; hasil masih placeholder). Diuji di Postgres lokal dengan data tiruan.
  - [x] Durasi: `claim()` di `scan-receipt` menyimpan `raw_result.timing.function_ms` (tanpa migrasi); layar periksa dan
    `useConfirmReceipt` mempertahankan kunci itu (dites). **[BERHENTI: pengguna]** Belum di-deploy: jalankan
    `npx supabase functions deploy scan-receipt --project-ref <ID proyek>`, lalu scan satu struk dan cek `raw_result->'timing'`.

**Kriteria selesai Fase B**: alur foto → review → transaksi berjalan di HP dan web; batas harian bekerja (percobaan ke-11 ditolak dengan pesan jelas);
kunci API tidak muncul di kode, log, atau bundle (`grep -r "sk-ant" .` kosong); gagal scan tidak mengurangi kuota; test `reconcile` lulus.

---

# Fase C: Mode offline (dompet, transaksi, budget)

**Tujuan**: pengguna bisa mencatat, mengubah, dan menghapus transaksi, dompet, dan budget tanpa internet; perubahan tersinkron otomatis saat online.
Ini fase yang paling banyak mengubah kode, jadi dikerjakan setelah A dan B. Patungan dan scan struk tetap butuh internet.

**Keputusan desain (jangan diubah tanpa alasan kuat)**
- **Hanya native (iOS/Android).** Dukungan SQLite di web masih eksperimental; web tetap memakai jalur online yang sudah ada. Buat antarmuka repositori
  (`src/features/<domain>/repo.ts`) dengan dua implementasi: `remote` (kode Supabase sekarang) dan `local` (SQLite), dipilih lewat `Platform.OS`.
  Hook di `api.ts` memanggil repositori, bukan Supabase langsung.
- **ID dibuat di klien.** Baris baru memakai `id = UUID klien` (dan `client_id = id` untuk transaksi), jadi ID lokal = ID server dan tidak perlu pemetaan.
- **Tanpa antrean outbox terpisah.** Tiap baris lokal punya kolom `dirty` (0/1). Push = upsert semua baris `dirty = 1` berdasarkan `id`, lalu tandai bersih. Aman diulang (idempoten).
- **Konflik = yang terakhir menulis menang.** Pull tidak menimpa baris yang masih `dirty` di perangkat; baris itu akan dikirim pada push berikutnya dan menimpa server.
  Data tiap pengguna bersifat pribadi, jadi konflik nyata hanya terjadi bila dua perangkat mengubah baris yang sama.
- **Hapus = soft delete** di kedua sisi. Tabel `budgets` belum punya `deleted_at`: tambahkan di migrasi C1.
- **Saldo dompet dihitung lokal** dengan rumus yang sama dengan view `wallet_balances`
  (saldo awal + pemasukan − pengeluaran − transfer keluar + transfer masuk, hanya baris tidak terhapus). Taruh sebagai fungsi murni + test.
- Kategori disalin ke lokal hanya untuk dibaca (cache).

## C1. Migrasi `supabase/migrations/0008_offline.sql`
- [ ] `alter table budgets add column if not exists deleted_at timestamptz;` dan indeks `budgets (user_id, updated_at)`.
- [ ] Pastikan semua tabel yang disinkronkan punya indeks `(user_id, updated_at)` (wallets, transactions, budgets; categories pada `user_id`).
- [ ] Ubah `useBudgets`/`useSaveBudget`/`useDeleteBudget`/`useCopyBudgets` (di `src/features/budgets/api.ts`): baca dengan `.is('deleted_at', null)`,
  hapus = isi `deleted_at`, simpan ulang (upsert) mengosongkan `deleted_at`, karena unik `(user_id, category_id, month)` juga mencakup baris yang sudah terhapus.
- [ ] **[BERHENTI: pengguna]** Jalankan SQL di SQL Editor, lalu konfirmasi.

## C2. Database lokal
- [ ] `npx expo install @react-native-community/netinfo` (expo-sqlite sudah terpasang).
- [ ] `src/db/local.ts`: buka `kantongin.db`; `src/db/migrations.ts`: migrasi bernomor memakai `PRAGMA user_version`.
  Tabel: `wallets`, `categories`, `transactions`, `budgets` (kolom sama dengan server + `dirty INTEGER DEFAULT 0`), dan `sync_state (table_name PRIMARY KEY, cursor TEXT)`.
- [ ] Database lokal terikat pada satu `user_id`; simpan di `sync_state` dan kosongkan semuanya bila pengguna lain masuk.

## C3. Repositori lokal
- [ ] Untuk `transactions`, `wallets`, `budgets`: implementasi `local` (baca dari SQLite; tulis = ubah baris + `dirty=1` + `updated_at` lokal) dan `remote` (kode sekarang).
  Setelah tulis lokal: invalidate query TanStack dan jadwalkan sinkron (debounce 1 detik).
- [ ] Fungsi murni `computeWalletBalances(wallets, transactions)` di `src/features/wallets/balance.ts` + test, termasuk transfer dan baris terhapus.
- [ ] Hook membaca lewat repositori sehingga layar (`Beranda`, `Transaksi`, `Budget`, form) tidak perlu tahu sumbernya.

## C4. Mesin sinkron (`src/db/sync.ts`)
Tulis terhadap antarmuka `LocalStore` dan `RemoteApi` agar bisa diuji dengan tiruan di memori (tanpa `expo-sqlite`).
- [ ] `syncAll()`: urutan **push lalu pull**, per tabel, dengan kunci agar tidak berjalan ganda.
  - Push: ambil baris `dirty=1`, kirim `upsert` per 200 baris (`onConflict: 'id'`); sukses → `dirty=0`. Gagal di tengah → baris tetap `dirty`.
  - Pull: `select * where updated_at > cursor order by updated_at limit 1000`, ulangi sampai habis; lewati baris yang `dirty` lokal;
    simpan cursor = `updated_at` terbesar. Gunakan `updated_at` dari server sebagai cursor (bukan jam perangkat).
- [ ] Pemicu: aplikasi dibuka, kembali ke foreground (`AppState`), koneksi kembali (`NetInfo`), setelah tulis lokal (debounce), tarik-untuk-segarkan.
  Gagal → coba lagi dengan backoff (5 dtk, 15 dtk, 60 dtk, maksimum 5 menit); jangan mencoba saat `NetInfo` melaporkan offline.
- [ ] Unit test (vitest, tiruan di memori): push baris baru; push ulang tidak menggandakan; pull baris yang lebih baru; pull tidak menimpa baris `dirty`;
  soft delete merambat dua arah; kegagalan di tengah push meninggalkan sisa tetap `dirty`; paginasi cursor melewati 1000 baris.

## C5. Autentikasi saat offline
- [ ] `AuthProvider`: sesi tersimpan harus tetap dianggap masuk saat offline. Jangan arahkan ke layar login karena gagal refresh token akibat jaringan;
  hanya keluarkan pengguna bila server menolak token (error autentikasi), bukan error jaringan.
- [ ] Keluar: bila ada baris `dirty`, tanyakan konfirmasi ("Ada N perubahan belum tersinkron"); setelah keluar, kosongkan database lokal.

## C6. Antarmuka status
- [ ] Indikator kecil di Beranda dan Pengaturan: "Offline", "Menyinkronkan…", "N perubahan menunggu", atau "Tersinkron HH:MM".
- [ ] Pengaturan: tombol **Sinkronkan sekarang**.
- [ ] Setiap pesan error jaringan di layar tulis diganti: pencatatan tidak pernah gagal karena offline.

## C7. Uji
- [ ] **[BERHENTI: pengguna]** Di HP: matikan internet, catat 3 transaksi, ubah budget, hapus 1 transaksi, tutup aplikasi sepenuhnya, buka lagi (data masih ada),
  nyalakan internet; dalam beberapa detik data muncul di web dan di Supabase Table Editor tanpa duplikat. Ulangi dengan dua perangkat yang mengubah baris sama.
- [ ] Perbarui README (status) dan centang kotak.

**Kriteria selesai Fase C**: skenario C7 lolos; test mesin sinkron lulus; web tetap berfungsi seperti sebelumnya; tidak ada panggilan Supabase langsung di layar
(semua lewat repositori); `typecheck` dan export web bersih.

---

# Fase D: Insight dan saran hemat

**Tujuan**: ringkasan bulanan, deteksi lonjakan, saran budget bulan depan dengan estimasi hemat dalam rupiah, prakiraan akhir bulan, dan deteksi langganan.
Aturan inti (nomor 3 di `AGENTS.md`): **semua angka dihitung kode**; model bahasa hanya menulis penjelasan dari angka itu.

**Keputusan desain**
- Logika hitung berupa fungsi murni di `supabase/functions/_shared/insights.ts` (tanpa API Deno agar bisa diuji vitest). Ubah `vitest.config.mjs`
  agar `include` mencakup `supabase/functions/_shared/**/*.test.ts`.
- Aturan deterministik (semua ambang dijadikan konstanta bernama dan diuji):
  - **Lonjakan**: kategori bulan ini > 1,3 × rata-rata 3 bulan sebelumnya, selisih ≥ Rp50.000, dan ada data minimal 2 bulan.
  - **Saran budget bulan depan** per kategori: dasar = rata-rata 3 bulan (atau bulan lalu bila data < 3 bulan), dibulatkan ke Rp5.000.
    Kategori *dapat dikurangi* (Hiburan, Belanja Online, Makan & Minum, Langganan) disarankan dasar × 0,9; kategori lain = dasar.
    `estimasi_hemat = dasar − saran`. Tampilkan angka dasarnya di samping saran.
  - **Prakiraan akhir bulan** (bulan berjalan): pengeluaran sejauh ini ÷ hari berlalu × hari dalam periode; bandingkan dengan total budget.
  - **Langganan**: pengeluaran dengan penjual (huruf kecil, tanpa angka/spasi ganda) yang sama muncul ≥ 3 kali dengan jarak 28–31 hari (± 3) dan nominal ± 10%.
  - Data kurang dari 1 bulan penuh → tampilkan "Data belum cukup" (jangan mengarang saran).
- **Pagar narasi**: setelah model menulis penjelasan, periksa bahwa setiap angka di teks ada di kumpulan angka `payload`. Bila ada angka asing, buang
  narasi model dan pakai narasi templat deterministik. Model hanya boleh menulis 3 sampai 5 kalimat, tanpa angka baru, tanpa saran investasi.

## D1. Migrasi `supabase/migrations/0009_insights.sql`
- [ ] Indeks unik `insights (user_id, month, kind)` (satu baris per jenis per bulan; payload berisi daftar), agar pembuatan ulang bersifat upsert.
- [ ] Fungsi `public.spending_by_category(p_from timestamptz, p_to timestamptz) returns table (category_id uuid, total numeric)`,
  `security invoker` (RLS berlaku), menjumlah `transactions` jenis expense yang tidak terhapus dalam rentang.
- [ ] `consume_insight(p_user uuid, p_limit int)` mirip `consume_scan` (kolom `insight_count`), hanya untuk service role.
- [ ] **[BERHENTI: pengguna]** Jalankan SQL, konfirmasi.

## D2. Logika murni + test
- [ ] `supabase/functions/_shared/insights.ts`: `detectAnomalies`, `suggestBudgets`, `forecastMonthEnd`, `detectRecurring`, `buildTemplateNarrative`, `numbersInPayload`, `narrativeIsSafe`.
  Test lengkap: ambang tepat di batas, data < 3 bulan, bulan tanpa data, pembulatan Rp5.000, dua langganan dengan nominal berbeda, narasi dengan angka asing ditolak.

## D3. Edge Function `supabase/functions/generate-insights/index.ts`
- [ ] `POST { month?: "YYYY-MM-01" }`: autentikasi pengguna → `consume_insight` (batas 5/hari) → ambil data lewat klien pengguna → hitung dengan `_shared/insights.ts`
  → minta model (lewat `_shared/ai.ts`, secret `GEMINI_API_KEY` yang sama) menulis narasi dari `payload` → `narrativeIsSafe` → upsert ke `insights`
  (`kind`: `monthly_summary`, `anomaly`, `budget_suggestion`, `forecast`, `subscription`). Gagal memanggil model → tetap simpan dengan narasi templat.
- [ ] **[BERHENTI: pengguna]** `npx supabase functions deploy generate-insights`.
- [ ] Penjadwalan otomatis bulanan di luar cakupan awal; insight dibuat saat pengguna membuka tab dan belum ada untuk bulan terakhir, atau menekan **Perbarui**.

## D4. Layar Insight
- [ ] `app/(tabs)/insights.tsx` (ganti placeholder): kartu **Ringkasan bulan lalu**, **Lonjakan**, **Saran budget bulan depan**, **Prakiraan akhir bulan**, **Langganan**.
- [ ] Tombol **Terapkan ke budget bulan depan** pada kartu saran: simpan saran ke `budgets` bulan berikutnya (pakai `useSaveBudget`, per kategori, tanpa menimpa tanpa konfirmasi).
- [ ] Pada langganan terdeteksi: **Simpan sebagai langganan** membuat baris `recurring_rules` (`auto_detected = true`).
- [ ] Teks kaki di semua kartu: "Saran berdasarkan catatanmu, bukan nasihat keuangan."

**Kriteria selesai Fase D**: dengan data uji 3 bulan, tiap angka di layar cocok dengan hitungan manual; narasi tidak memuat angka di luar payload;
pengguna baru tanpa data melihat "Data belum cukup"; test `_shared/insights` lulus; kunci API tidak bocor.

---

# Urutan baru

**UI4 → F2 → B → R → D → C.** UI4 (desain) dikerjakan dulu atas permintaan pengguna (2026-11-25). Beta dirilis setelah scan struk agar patungan dan scan struk dipakai orang nyata lebih dulu, sementara insight
butuh beberapa bulan data dan mode offline paling banyak mengubah lapisan data.
F2 (CI) dimajukan (2026-11-25): saat upgrade SDK 58, `npm test` rusak diam-diam karena `vite` ikut terhapus, dan baru ketahuan
saat diperiksa manual. CI menangkap hal seperti ini di setiap push, penting karena agen bekerja tanpa diawasi.
- Fase F (selain F2) dan G belum masuk urutan; jadwalnya diputuskan nanti.
- Nomor migrasi di C1 dan D1 ditulis dengan urutan lama. Saat fase itu dikerjakan, pakai nomor kosong berikutnya dan perbarui judul langkahnya.
- Tabel "Urutan dan ketergantungan" di atas tetap berlaku untuk ketergantungan antarfase.

---

# Fase R: Rilis beta

**Tujuan**: Kantongin bisa dipasang dan dipakai orang di luar pengembang, dengan akun yang aman, dokumen hukum dasar, dan jalur masukan.
Cara teknis tiap langkah diputuskan saat langkah itu dikerjakan.

## R1. Identitas aplikasi
- [ ] Ganti bundle id `com.example.kantongin` di `app.json` (iOS dan Android) dengan id milik pengguna.
- [ ] **[BERHENTI: pengguna]** Cek ketersediaan nama "Kantongin" di Play Store, App Store, dan domain; putuskan nama akhir.

## R2. Akun
- [ ] **[BERHENTI: pengguna]** Nyalakan konfirmasi email dan atur SMTP sendiri di Supabase (lihat Lampiran nomor 6).
- [x] Lupa password: minta tautan reset dan atur password baru. Layar Masuk → **Lupa kata sandi?** → `resetPasswordForEmail` dengan
  `redirectTo = Linking.createURL('/reset-password')`. Web: Supabase membaca token dari URL (`detectSessionInUrl`). HP: token ada di hash
  deep link, dibaca `parseAuthLink` (`src/features/auth/redirect.ts`, dites) lalu `setSession`. Layar `app/reset-password.tsx` memanggil
  `updateUser({ password })`. Alamat tujuan harus ada di **Redirect URLs** Supabase, kalau tidak tautan jatuh ke Site URL.
- [ ] Login Google dan Apple.
- [x] Hapus akun beserta semua datanya, dengan konfirmasi yang jelas. Pengaturan → **Hapus akun** (`app/account/delete.tsx`, ketik
  HAPUS) → Edge Function `delete-account` (service role hanya di fungsi): hapus foto `receipts/<user_id>/`, `delete_user_data`
  (`0008_delete_account.sql`, hanya service role), lalu `auth.admin.deleteUser`. Tiap langkah aman diulang.
  Data patungan (pilihan paling aman bagi anggota lain: saldo mereka tidak berubah):
  grup milik pengguna dengan anggota berakun lain pindah ke anggota berakun yang paling lama bergabung; grup yang hanya berisi pengguna
  dan tamu dihapus; keanggotaan pengguna di grup yang tetap ada menjadi tamu bernama sama ("Mantan anggota" bila kosong), jadi
  pengeluaran yang dia bayar, porsinya, dan pelunasannya tetap ada dan bisa ditautkan lagi (`claim_guest`) bila orangnya kembali.
  Data pribadi dihapus permanen (pengecualian sengaja dari aturan soft delete). Uji: `supabase/tests/delete_account.sql` (13 skenario)
  dan uji ujung ke ujung di Supabase lokal (2026-12-01: 401 tanpa token, 400 tanpa konfirmasi, lalu foto, data, dan akun auth terhapus).
- [ ] **[BERHENTI: pengguna]** Jalankan `0008` di SQL Editor, deploy `delete-account`, isi Redirect URLs, lalu uji lupa kata sandi dan
  hapus akun di iPhone (langkah persis ada di README bagian "Akun").

## R3. Dokumen hukum
- [ ] Kebijakan privasi dan syarat penggunaan dalam Bahasa Indonesia, bisa dibuka dari aplikasi dan web.
- [ ] **[BERHENTI: pengguna]** Pengguna meninjau isinya sebelum terbit.

## R4. Distribusi
- [ ] **[BERHENTI: pengguna]** PWA di domain sendiri. Ini juga jalur gratis untuk pengguna iPhone (Safari → Bagikan → Tambahkan ke
  Layar Utama); cek manifest dan ikon `public/` tampil benar di iOS.
- [ ] **[BERHENTI: pengguna]** APK lewat EAS Build, dibagikan lewat Play Console internal testing.
- [ ] **[BERHENTI: pengguna]** iOS lewat TestFlight: butuh akun Apple Developer (USD 99/tahun) dan `npx eas-cli init` (menambah
  `extra.eas.projectId` di `app.json`). Pengguna memutuskan apakah dan kapan mendaftar. Catatan: Expo Go dari App Store hanya mendukung
  SDK terbaru, jadi untuk penguji di luar pengembang dipakai TestFlight atau PWA, bukan Expo Go.
- [x] **[BERHENTI: pengguna]** Supabase paket gratis mem-pause proyek yang tidak dipakai sekitar 7 hari (terjadi 2026-11-25).
  **Keputusan pengguna (2026-12-01): tetap di paket gratis untuk sekarang.** Ditinjau ulang sebelum beta dibuka untuk umum atau bila
  salah satu batas di bawah mulai tersentuh.
  Konsekuensi dan mitigasi:
  - *Pause* setelah sekitar seminggu tanpa aktivitas database. Mitigasi: `.github/workflows/keepalive.yml` mengirim satu GET baca-saja
    ke REST API tiap 3 hari (secret repo `SUPABASE_URL` dan `SUPABASE_PUBLISHABLE_KEY`, kunci publik). Run merah = proyek mungkin
    ter-pause; pulihkan dari Dashboard (data tetap ada). Catatan: GitHub mematikan jadwal di repo publik setelah 60 hari tanpa aktivitas
    repo (ada email peringatan; aktifkan lagi di tab Actions). Jadwal hanya jalan dari branch default.
  - *Tanpa cadangan*: paket gratis tidak punya cadangan harian yang bisa diunduh atau dipulihkan. Mitigasi: sebelum menjalankan migrasi
    yang mengubah data dan secara berkala (mis. bulanan), pengguna mengambil dump
    `npx supabase db dump --db-url "<connection string dari Dashboard > Connect>" --data-only -f <folder di luar repo>/kantongin.sql`
    (tanpa `link`) dan menyimpannya di luar repo, karena berisi data keuangan. Foto struk tidak ikut dump.
  - *Batas ukuran*: database 500 MB (paket gratis) dan Storage 1 GB. Foto struk paling cepat memenuhi Storage (maks. 5 MB per foto,
    biasanya jauh lebih kecil setelah dikompres di aplikasi). Mitigasi: pantau **Reports/Usage** di Dashboard; hapus struk ikut menghapus
    fotonya (B6) dan hapus akun menghapus semua fotonya.
  - *Email bawaan terbatas*: layanan email bawaan Supabase hanya untuk uji (kuota sangat kecil per jam dan bisa hanya terkirim ke
    anggota tim proyek). Lupa kata sandi dan konfirmasi email untuk penguji butuh SMTP sendiri (langkah pertama R2).

## R5. Masukan
- [x] Tombol **Kirim masukan** di Pengaturan. Jalur: `mailto:` ke alamat di `EXPO_PUBLIC_FEEDBACK_EMAIL` (`.env`; kosong = tombol tidak
  tampil), subjek dan isi awal berisi versi aplikasi dan jenis perangkat saja (`src/features/feedback/logic.ts`, dites). Alasan: gratis,
  tanpa layanan atau akun tambahan, jalan di web, Android, dan iPhone, dan pengembang bisa membalas langsung. Alamat juga tampil di bawah
  tombol untuk perangkat tanpa aplikasi email. Ganti ke formulir bila masukan perlu dikumpulkan dalam tabel.

**Kriteria selesai Fase R**: pengguna baru bisa mendaftar (email terkonfirmasi, Google, atau Apple), memulihkan password, dan menghapus
akunnya; aplikasi terpasang dari Play internal testing dan dari PWA di domain sendiri; kebijakan privasi dan syarat bisa dibuka;
masukan sampai ke pengembang.

---

# Fase F: Fondasi

**Tujuan**: perubahan bisa dirilis dengan aman dan berulang, dan masalah di tangan pengguna terlihat tanpa membocorkan data keuangan.

## F1. Database
- [ ] `supabase db push` menggantikan SQL Editor. Perbaiki riwayat migrasi dulu (lihat "Aturan khusus rencana ini").
- [ ] Proyek Supabase terpisah untuk staging dan produksi.

## F2. CI (dimajukan, dikerjakan sebelum Fase B)
Repo: `github.com/gavinadlan/Kantongin`. Belum ada folder `.github/`.

F2a. Pemeriksaan aplikasi
- [x] `.github/workflows/ci.yml`: jalan pada `push` dan `pull_request` ke semua branch. Satu job di `ubuntu-latest`, Node 22
  (React Native 0.88 butuh Node >= 22.13; pakai `actions/setup-node` dengan `node-version: 22` dan `cache: npm`).
- [x] Langkah: `npm ci` (memakai `.npmrc` yang sudah ada; jangan tambah `--force`), `npm run typecheck`, `npm test`, lalu
  `CI=1 npx expo export --platform web --output-dir dist-ci`. Export tidak butuh Supabase asli: isi `EXPO_PUBLIC_SUPABASE_URL` dan
  `EXPO_PUBLIC_SUPABASE_ANON_KEY` di workflow dengan nilai palsu yang jelas (mis. `https://ci-placeholder.supabase.co` dan `ci-placeholder`).
  **Jangan** memakai nilai dari `.env` atau secret asli.
- [x] Tambah skrip `"check": "npm run typecheck && npm test"` di `package.json` agar pengguna dan agen bisa menjalankan hal yang sama secara lokal.
- [x] `concurrency` per branch (batalkan run lama saat ada push baru) dan `timeout-minutes` agar run macet tidak menghabiskan kuota.
- [x] README: lencana status CI dan satu paragraf "Pemeriksaan otomatis" (apa yang dicek, cara melihat hasil di tab Actions).

F2b. Tes SQL (bisa sesi terpisah)
- [x] Job kedua: Supabase lokal di runner (`supabase/setup-cli` lalu `supabase start` / `supabase db reset` **lokal**, yang menjalankan
  semua migrasi berurutan di database sementara milik runner). Ini **bukan** proyek Supabase pengguna dan tidak memakai `db push` atau `link`.
- [x] Jalankan `supabase/tests/*.sql` dengan `psql` ke database lokal itu. Tes sengaja diakhiri error berisi ringkasan, jadi skrip
  dianggap lulus hanya bila keluaran memuat `LULUS:` dan tidak memuat `GAGAL`. Taruh skripnya di `scripts/run-sql-tests.sh`.
  Catatan: run pertama hijau 2026-11-25 (1 menit 24 detik; claim_guest 19 dan group_hardening 40 skenario LULUS).
  `supabase/config.jsonc` hanya untuk lokal (Postgres 17, samakan dengan proyek asli).
- [x] Bila `supabase start` terlalu lama atau tidak stabil di Actions, catat alasannya di sini dan jadikan job ini manual
  (`workflow_dispatch`), jangan dihapus. Stabil: hijau pada `a78463d` dan `ce01701`, jadi job tetap otomatis. Postgres proyek 17.11 (cocok).

- [x] **[BERHENTI: pengguna]** F2a: run pertama hijau 2026-11-25.
- [x] **[BERHENTI: pengguna]** F2b (run pertama hijau 2026-11-25): minta pengguna `git push`, membuka tab **Actions** di GitHub, dan memastikan run hijau. Bila merah,
  pengguna menempel log langkah yang gagal. Opsional: aktifkan *branch protection* di `main` agar merge butuh CI hijau
  (Settings → Branches).

## F3. Pemantauan
- [ ] Pemantauan error. Laporan tidak memuat nominal, nama, atau data keuangan lain.
- [ ] Analitik penggunaan tanpa nominal dan tanpa nama.

## F4. Pembaruan
- [ ] EAS Update untuk mengirim perbaikan JavaScript tanpa build baru.

**Kriteria selesai Fase F**: migrasi baru masuk ke staging lalu produksi lewat `db push`; setiap push ke GitHub menjalankan keempat
pemeriksaan; error dan peristiwa analitik terlihat tanpa nominal atau nama.

---

# Fase G: Patungan untuk pertumbuhan

**Tujuan**: patungan menjadi pintu masuk pengguna baru. Tamu bisa melihat dan menyelesaikan bagiannya, lalu terdorong membuat akun.

## G1. Tamu
- [ ] Tautan baca-saja untuk tamu: melihat saldo dan pengeluaran grup tanpa akun.
- [ ] Metrik corong tamu → akun (dibuka, bergabung, membuat akun), tanpa nominal atau nama (lihat F3).

## G2. Penagihan
- [ ] **Ingatkan** lewat tautan `wa.me` berisi pesan siap kirim.
- [ ] Info pembayaran penerima (mis. nomor rekening atau e-wallet) ditampilkan ke yang berutang. Aplikasi tidak memindahkan uang.

## G3. Pengeluaran grup
- [ ] Pengeluaran rutin grup (mis. sewa atau langganan bersama).
- [ ] Mata uang trip. **Perlu desain dulu** (kurs, pembulatan, saldo campuran) sebelum ada kode.

**Kriteria selesai Fase G**: tamu tanpa akun bisa membuka tautan dan melihat bagiannya; pengingat dan info pembayaran terkirim lewat
WhatsApp; corong tamu → akun terukur.

---

# Di luar cakupan

Tidak dikerjakan di fase mana pun:
- Memindahkan uang (pembayaran, dompet digital, penagihan otomatis).
- Scraping bank atau mengambil mutasi rekening dengan kredensial pengguna.
- Saran investasi.

---

# Lampiran: catatan skema dan jebakan yang sudah diketahui

1. **View `budget_progress` jangan dipakai.** Ia memakai `date_trunc('month', occurred_at)` pada zona UTC dan mengabaikan `profiles.month_start_day`,
   sehingga hasilnya bergeser untuk pengguna di Jakarta. Aplikasi menghitung realisasi budget di klien dengan `periodFor` (`src/lib/date.ts`).
2. `profiles.month_start_day` (tanggal gajian) belum dipakai di layar mana pun; semua periode memakai tanggal 1. Menambahkannya = pengaturan di tab
   Pengaturan + mengganti pemanggilan `periodFor(new Date())` di Beranda, Transaksi, Budget, dan form transaksi.
3. `ai_usage.day` bawaan memakai `current_date` (UTC). Fungsi baru di atas memakai tanggal Asia/Jakarta secara eksplisit; jangan mencampur keduanya.
4. Bucket Storage `receipts` belum ada sampai migrasi B1 dijalankan.
5. Hanya pemilik grup yang boleh menambah anggota (RLS); bergabung dan tamu ditangani oleh A1. Nama anggota lain dibaca lewat fungsi `group_member_names` (A3a), bukan langsung dari `profiles`.
6. Konfirmasi email dimatikan hanya untuk pengembangan. Nyalakan lagi dan atur SMTP sebelum rilis publik (R2). Email bawaan Supabase
   juga dipakai tautan lupa kata sandi dan kuotanya sangat kecil (lihat R4).
7. Identitas aplikasi masih `com.example.kantongin` di `app.json`; ganti sebelum build store. Nama "Kantongin" belum dicek ketersediaannya di store/domain (R1).
8. Belum ada notifikasi push (di Expo Go terbatas). Peringatan budget saat ini hanya di dalam aplikasi; push butuh development build (EAS).
9. Kunci di `.env` adalah kunci publik (anon/publishable). Kunci `service_role`/`secret` tidak boleh masuk ke aplikasi atau repositori.

## Backlog di luar fase (urutan bebas)
Pengaturan tanggal gajian · target tabungan (`goals`) · daftar dan pengingat langganan (`recurring_rules`) · ekspor CSV ·
notifikasi push via development build · tanya-jawab dengan data sendiri (F19) · bahasa lain · mata uang lain untuk pencatatan pribadi.
Sudah dipindah: hapus akun, login Google/Apple, dan rilis APK/PWA ke Fase R; mata uang untuk patungan ke Fase G (mata uang trip).
