import { useEffect, useState } from 'react';
import { AccessibilityInfo, useColorScheme, useWindowDimensions } from 'react-native';
import { resolveScheme } from '@/features/appearance/logic';
import { useAppearance } from '@/features/appearance/store';

// Palet dan kontras: docs/DESIGN.md. Gaya "kartun tegas": garis tepi tebal (outline), bayangan keras bergeser
// ke kanan bawah (shadow), kartu warna cerah. Aksen biru (accent) tidak dipakai untuk teks kecil.
const light = {
  bg: '#FFFFFF', // latar layar putih; kartu dibedakan oleh garis tepi dan bayangan
  card: '#FFFFFF', // kartu dan input
  text: '#0B2534', // tinta biru gelap
  muted: '#4A6172',
  border: '#D3E3EC', // garis pemisah tipis di dalam kartu (dekoratif)
  lineStrong: '#0B2534', // tepi komponen (input, chip)
  outline: '#0B2534', // garis tepi tebal kartu dan tombol
  shadow: '#0B2534', // bayangan keras
  accent: '#1C86C8', // biru: progres utama, cincin fokus (non-teks, 3,6:1 di latar)
  coin: '#FFB020',
  primary: '#0B2534',
  primaryText: '#FFFFFF',
  income: '#15803D',
  expense: '#B42318',
  warn: '#B54708',
  chip: '#E1EDF5', // lintasan progres
  // Kartu bersorot: latar biru tua, teks putih (5,8:1).
  heroBg: '#0E6BA3',
  onHero: '#FFFFFF',
  onHeroMuted: '#DCEEFA',
  // Warna kartu ringkasan (tile) dan pil menu aktif. Teks di atasnya selalu `onTile` (tinta), di mode gelap juga.
  yellow: '#FFC233',
  aqua: '#5EDFCF',
  mint: '#CDF3EC',
  sky: '#A9D9F2',
  peach: '#FFD9C7',
  onTile: '#0B2534',
  onTileMuted: '#2E4A5C',
  badge: '#FFFFFF', // latar lingkaran ikon, pil, dan kotak logo
};

const dark: typeof light = {
  bg: '#061826',
  card: '#0F2738',
  text: '#E6F1F8',
  muted: '#9BB3C3',
  border: '#1F3A4D',
  lineStrong: '#6E93AA',
  outline: '#6E93AA',
  shadow: '#000000',
  accent: '#4DB3F0',
  coin: '#FFB020',
  primary: '#FFC233',
  primaryText: '#0B2534',
  income: '#4ADE80',
  expense: '#F87171',
  warn: '#FBBF24',
  chip: '#183449',
  heroBg: '#0D5C8D',
  onHero: '#FFFFFF',
  onHeroMuted: '#D3E9F7',
  yellow: '#FFC233',
  aqua: '#5EDFCF',
  mint: '#B9EDE3',
  sky: '#A9D9F2',
  peach: '#FFD0BA',
  onTile: '#0B2534',
  onTileMuted: '#2E4A5C',
  badge: '#FFFFFF',
};

export type Theme = typeof light;

/** Mode yang dipakai: pilihan Tampilan di Pengaturan, atau mode perangkat bila "Ikuti sistem". */
export function useColorMode(): 'light' | 'dark' {
  const system = useColorScheme();
  const mode = useAppearance((s) => s.mode);
  return resolveScheme(mode, system);
}

export function useTheme(): Theme {
  return useColorMode() === 'dark' ? dark : light;
}

/** `inset`: jarak tepi kiri teks di kartu hero, juga dipakai bagian di bawahnya agar tepi kirinya sejajar. */
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, inset: 20, xl: 24, xxl: 32, xxxl: 48 };

// Breakpoint (lebar jendela): compact < 640 satu kolom penuh; medium 640-1023 satu kolom di tengah;
// expanded >= 1024 sidebar kiri + isi dua kolom. Lihat docs/DESIGN.md.
export const breakpoints = { medium: 640, expanded: 1024 };
/** columnMax: layar di dalam shell; formMax: form di luar shell; authMax: login dan gabung grup. */
export const layout = { columnMax: 600, formMax: 560, authMax: 440, wideMax: 1040, sidebar: 232, heroColumn: 400 };
export type Breakpoint = 'compact' | 'medium' | 'expanded';

export function useBreakpoint(): Breakpoint {
  const { width } = useWindowDimensions();
  if (width >= breakpoints.expanded) return 'expanded';
  if (width >= breakpoints.medium) return 'medium';
  return 'compact';
}

/** true bila pengguna mengaktifkan "kurangi gerakan" (sistem operasi atau browser). */
export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => active && setReduce(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      active = false;
      sub?.remove();
    };
  }, []);
  return reduce;
}

/** Radius sesuai tingkat: kecil 8, tombol/input 14, kartu 20, kartu besar 24, chip pil. */
export const radius = { sm: 8, md: 14, lg: 20, xl: 24, pill: 999 };

/** Tebal garis tepi kartu, tombol, input, dan chip. */
export const strokeWidth = 2;

// Font: Poppins untuk judul dan angka besar, Inter untuk isi. Dimuat di app/_layout.tsx.
// Bila gagal dimuat, dipakai font sistem dengan ketebalan yang sama.
const FAMILY = {
  display: ['Poppins_600SemiBold', '600'],
  displayBold: ['Poppins_700Bold', '700'],
  body: ['Inter_400Regular', '400'],
  medium: ['Inter_500Medium', '500'],
  semibold: ['Inter_600SemiBold', '600'],
  bold: ['Inter_700Bold', '700'],
} as const;
export type FontRole = keyof typeof FAMILY;

let fontsLoaded = false;
export function setFontsLoaded(ok: boolean) {
  fontsLoaded = ok;
}

export function font(role: FontRole): { fontFamily?: string; fontWeight?: '400' | '500' | '600' | '700' } {
  const [family, weight] = FAMILY[role];
  return fontsLoaded ? { fontFamily: family } : { fontWeight: weight };
}

/** fontWeight dari gaya lama (mis. '600') -> peran font Inter yang sesuai. */
export function bodyRoleFor(weight: unknown): FontRole {
  if (weight === '500') return 'medium';
  if (weight === '600') return 'semibold';
  if (weight === '700' || weight === 'bold' || weight === '800') return 'bold';
  return 'body';
}
