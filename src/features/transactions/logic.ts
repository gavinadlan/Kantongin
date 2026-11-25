import type { IconName } from '@/components/ui';
import { dayKey, dayLabel } from '@/lib/date';
import type { TxnType } from '@/types/database';

export type TxnFilter = 'all' | Exclude<TxnType, 'transfer'>;

/** Transfer antardompet hanya tampil di "all". */
export function filterTxns<T extends { type: TxnType }>(txns: T[], filter: TxnFilter): T[] {
  return filter === 'all' ? txns : txns.filter((x) => x.type === filter);
}

export interface DayGroup<T> {
  key: string;
  label: string;
  items: T[];
}

/** Kelompokkan per tanggal lokal. Urutan kelompok dan isinya mengikuti urutan masukan (terbaru dulu dari query). */
export function groupByDay<T extends { occurred_at: string }>(txns: T[], now: Date): DayGroup<T>[] {
  const groups = new Map<string, DayGroup<T>>();
  for (const x of txns) {
    const date = new Date(x.occurred_at);
    const key = dayKey(date);
    const group = groups.get(key);
    if (group) group.items.push(x);
    else groups.set(key, { key, label: dayLabel(date, now), items: [x] });
  }
  return [...groups.values()];
}

// Nama kategori bawaan (0001_init.sql). Kolom `icon` di database memakai nama ikon di luar Feather, jadi tidak dipakai.
const CATEGORY_ICONS = new Map<string, IconName>([
  ['makan & minum', 'coffee'],
  ['belanja harian', 'shopping-cart'],
  ['transportasi', 'map-pin'],
  ['tagihan & utilitas', 'file-text'],
  ['hiburan', 'film'],
  ['kesehatan', 'heart'],
  ['pendidikan', 'book-open'],
  ['belanja online', 'package'],
  ['langganan', 'repeat'],
  ['lainnya', 'more-horizontal'],
  ['gaji', 'briefcase'],
  ['bonus', 'gift'],
  ['pemasukan lain', 'plus-circle'],
]);

export function categoryIcon(name: string | null | undefined): IconName {
  return CATEGORY_ICONS.get(name?.trim().toLowerCase() ?? '') ?? 'tag';
}
