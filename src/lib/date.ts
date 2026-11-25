/**
 * Periode bulanan. Secara default 1 s.d. akhir bulan; jika pengguna mengatur
 * tanggal gajian (monthStartDay 1..28), periode berjalan dari tanggal itu
 * sampai sehari sebelum tanggal yang sama di bulan berikutnya.
 */
export interface Period {
  start: Date; // inklusif
  end: Date; // eksklusif
  /** Tanggal 1 pada bulan tempat periode DIMULAI; cocok dengan kolom budgets.month */
  monthKey: string; // "YYYY-MM-01"
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}

export function periodFor(date: Date, monthStartDay = 1): Period {
  const day = Math.min(Math.max(monthStartDay, 1), 28);
  let year = date.getFullYear();
  let month = date.getMonth();
  if (date.getDate() < day) {
    month -= 1;
    if (month < 0) {
      month = 11;
      year -= 1;
    }
  }
  const start = new Date(year, month, day, 0, 0, 0, 0);
  const end = new Date(year, month + 1, day, 0, 0, 0, 0);
  return { start, end, monthKey: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-01` };
}

export function shiftPeriod(period: Period, deltaMonths: number, monthStartDay = 1): Period {
  const ref = new Date(period.start.getFullYear(), period.start.getMonth() + deltaMonths, Math.min(Math.max(monthStartDay, 1), 28));
  return periodFor(ref, monthStartDay);
}

const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export function periodLabel(period: Period): string {
  return `${MONTHS_ID[period.start.getMonth()]} ${period.start.getFullYear()}`;
}

export function formatDateShort(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS_ID[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}

const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/** "Rabu, 25 November 2026". */
export function formatDateLong(date: Date): string {
  return `${DAYS_ID[date.getDay()]}, ${date.getDate()} ${MONTHS_ID[date.getMonth()]} ${date.getFullYear()}`;
}

/** Kunci tanggal lokal "YYYY-MM-DD". */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "Hari ini", "Kemarin", atau "Senin, 23 November" (dengan tahun bila bukan tahun ini). */
export function dayLabel(date: Date, now: Date): string {
  if (dayKey(date) === dayKey(now)) return 'Hari ini';
  if (dayKey(date) === dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Kemarin';
  const long = formatDateLong(date);
  return date.getFullYear() === now.getFullYear() ? long.replace(/ \d{4}$/, '') : long;
}

/** Sapaan menurut jam lokal: pagi (04.00–10.59), siang (11.00–14.59), sore (15.00–17.59), malam (selain itu). */
export function greetingFor(date: Date): string {
  const h = date.getHours();
  if (h >= 4 && h < 11) return 'Selamat pagi';
  if (h >= 11 && h < 15) return 'Selamat siang';
  if (h >= 15 && h < 18) return 'Selamat sore';
  return 'Selamat malam';
}

/** Nama depan untuk sapaan; kosong bila tidak ada nama. */
export function firstName(fullName: unknown): string {
  if (typeof fullName !== 'string') return '';
  return fullName.trim().split(/\s+/)[0] ?? '';
}
