/** Pilihan tampilan di Pengaturan. `system` mengikuti mode terang/gelap perangkat. */
export type ThemeMode = 'system' | 'light' | 'dark';

export const THEME_MODES = [
  ['system', 'Otomatis'],
  ['light', 'Terang'],
  ['dark', 'Gelap'],
] as const satisfies ReadonlyArray<readonly [ThemeMode, string]>;

/** Mode yang dipakai: pilihan pengguna, atau mode perangkat bila `system` (tanpa info = terang). */
export function resolveScheme(mode: ThemeMode, system: string | null | undefined): 'light' | 'dark' {
  if (mode === 'light' || mode === 'dark') return mode;
  return system === 'dark' ? 'dark' : 'light';
}

/** Nilai tersimpan yang rusak atau dari versi lama kembali ke `system`. */
export function parseThemeMode(value: unknown): ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}
