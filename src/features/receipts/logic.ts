/** Logika murni scan struk di aplikasi (tanpa impor Supabase/React). */

/** Kode balasan scan-receipt -> pesan untuk pengguna. null = tidak ada masalah (lanjut ke layar periksa). */
export function scanErrorMessage(status: number | null): string | null {
  if (status === null) return 'Scan gagal. Periksa koneksi internet, lalu coba lagi atau isi manual.';
  if (status >= 200 && status < 300) return null;
  // 409: struk ini sudah dibaca sebelumnya; hasilnya tetap bisa diperiksa.
  if (status === 409) return null;
  if (status === 429) return 'Batas scan hari ini tercapai';
  if (status === 503) return 'Layanan scan sedang penuh, coba lagi nanti atau isi manual';
  if (status === 422 || status === 502) return 'Struk tidak terbaca, isi manual atau foto ulang';
  if (status === 401) return 'Sesi Anda berakhir. Masuk lagi, lalu scan ulang.';
  return 'Scan gagal. Coba lagi sebentar lagi atau isi manual.';
}

/** Lebar foto setelah dikecilkan: maks. 1200 px, tidak pernah diperbesar. */
export const MAX_PHOTO_WIDTH = 1200;
export function targetWidth(width: number): number | null {
  return width > MAX_PHOTO_WIDTH ? MAX_PHOTO_WIDTH : null;
}
