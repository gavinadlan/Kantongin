/**
 * Uang di sisi aplikasi selalu berupa bilangan bulat rupiah (number integer).
 * Jangan pakai pecahan untuk perhitungan; database menyimpan NUMERIC(14,2).
 */

/** 1500000 -> "Rp1.500.000" ; -2500 -> "-Rp2.500" */
export function formatRupiah(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const digits = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}Rp${digits}`;
}

/**
 * Mengubah input pengguna menjadi rupiah bulat.
 * "15.000" -> 15000 ; "Rp 1.500.000" -> 1500000 ; "" -> 0
 * Titik dan koma dianggap pemisah ribuan (rupiah tidak memakai sen).
 */
export function parseRupiah(input: string): number {
  const digits = input.replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : 0;
}

/** Format angka untuk kolom input (tanpa "Rp"): 15000 -> "15.000" */
export function formatAmountInput(value: number): string {
  if (!value) return '';
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Nilai dari database (NUMERIC bisa berupa string) -> rupiah bulat */
export function fromDb(value: number | string | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Math.round(Number(value));
}

/** Seperti parseRupiah, tetapi tanda minus di depan dipertahankan (mis. pembulatan struk "-50" -> -50). */
export function parseSignedRupiah(input: string): number {
  const n = parseRupiah(input);
  return input.trim().startsWith('-') && n > 0 ? -n : n;
}
