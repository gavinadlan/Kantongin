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
