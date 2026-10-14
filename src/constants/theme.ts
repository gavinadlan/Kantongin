import { useEffect, useState } from 'react';
import { AccessibilityInfo, useColorScheme, useWindowDimensions } from 'react-native';

// Palet dan kontras: docs/DESIGN.md. Tosca (accent) hanya untuk satu hal penting per layar dan cincin fokus,
// bukan untuk teks kecil (3,3:1 di putih). Tombol utama memakai Tinta (primary).
const light = {
  bg: '#F4F7F6', // kertas
  card: '#FFFFFF', // lembar
  text: '#0B2B2A', // tinta
  muted: '#566B67',
  border: '#DCE5E3', // garis pemisah (dekoratif)
  lineStrong: '#788C88', // tepi input, tombol sekunder, chip (>= 3:1)
  accent: '#0E9F8E', // tosca
  coin: '#FFB020',
  primary: '#0B2B2A',
  primaryText: '#FFFFFF',
  income: '#15803D',
  expense: '#B42318',
  warn: '#B54708',
  chip: '#E7EEEC', // isian lembut: lintasan progres
};

const dark: typeof light = {
  bg: '#071A19',
  card: '#0E2524',
  text: '#E8F1EF',
  muted: '#93AAA6',
  border: '#1F3B39',
  lineStrong: '#5E7975',
  accent: '#2CC7B2',
  coin: '#FFB020',
  primary: '#E8F1EF',
  primaryText: '#071A19',
  income: '#4ADE80',
  expense: '#F87171',
  warn: '#FBBF24',
  chip: '#14302E',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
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

/** Radius sesuai tingkat: input/tombol 12, kartu 16, kartu hero 24, chip pil. */
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 };

// Font: Poppins untuk judul dan angka besar, Inter untuk isi. Dimuat di app/_layout.tsx.
// Bila gagal dimuat, dipakai font sistem dengan ketebalan yang sama.
const FAMILY = {
  display: ['Poppins_600SemiBold', '600'],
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
