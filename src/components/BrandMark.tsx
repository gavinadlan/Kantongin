import { Image, View } from 'react-native';
import { useColorMode } from '@/constants/theme';

// PNG dari assets/brand/png (bukan SVG: berkas SVG membawa metadata C2PA besar). Aturan: assets/brand/BRAND.md.
const SYMBOL = require('../../assets/brand/png/kantongin-symbol-1024.png');
const LOCKUP = require('../../assets/brand/png/kantongin-horizontal-1200.png');
// Belum ada PNG versi latar gelap berwarna; di mode gelap dipakai versi satu warna putih.
const LOCKUP_WHITE = require('../../assets/brand/png/kantongin-horizontal-white-1200.png');
const LOCKUP_RATIO = 246 / 1200;

/**
 * Logo Kantongin. Horizontal minimal lebar 96 px, simbol minimal 32 px. Ruang kosong di sekeliling
 * = 1/4 tinggi logo (± tinggi celah kancing).
 */
export function BrandMark({
  variant = 'horizontal',
  size,
  flushStart,
}: {
  variant?: 'horizontal' | 'symbol';
  size?: number;
  /** Tanpa ruang kosong di kiri, agar tepi kiri logo sejajar tepi teks di bawahnya (ruang kosong dari margin halaman). */
  flushStart?: boolean;
}) {
  const dark = useColorMode() === 'dark';
  const width = variant === 'symbol' ? Math.max(32, size ?? 40) : Math.max(96, size ?? 132);
  const height = variant === 'symbol' ? width : Math.round(width * LOCKUP_RATIO);
  const source = variant === 'symbol' ? SYMBOL : dark ? LOCKUP_WHITE : LOCKUP;
  return (
    <View style={{ padding: Math.round(height / 4), paddingLeft: flushStart ? 0 : Math.round(height / 4) }}>
      <Image source={source} style={{ width, height }} resizeMode="contain" accessibilityRole="image" accessibilityLabel="Kantongin" />
    </View>
  );
}
