// FASE 2: scan struk. Belum diimplementasikan.
// Rencana (lihat docs/PROJECT_STRUCTURE.md):
//  1. Terima receipt_id milik pengguna yang sudah login.
//  2. Cek batas harian di tabel ai_usage.
//  3. Ambil foto dari Storage, kirim ke model dengan kemampuan baca gambar.
//  4. Simpan hasil ke receipts + receipt_items (status needs_review).
// Kunci API disimpan sebagai secret: `supabase secrets set GEMINI_API_KEY=... GEMINI_MODEL=... (lihat docs/PLAN.md Fase B)`
Deno.serve(() =>
  new Response(JSON.stringify({ error: 'not_implemented' }), {
    status: 501,
    headers: { 'Content-Type': 'application/json' },
  }),
);
