import Feather from '@expo/vector-icons/Feather';
import { Href, useRouter } from 'expo-router';
import { Tappable } from '@/components/ui';
import { radius, spacing, useTheme } from '@/constants/theme';

/** Tombol kembali di header layar detail (compact/medium). Tanpa riwayat (dibuka dari tautan), ke `fallback`. */
export function HeaderBack({ fallback }: { fallback: Href }) {
  const t = useTheme();
  const router = useRouter();
  return (
    <Tappable
      accessibilityLabel="Kembali"
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
      style={{ marginLeft: spacing.sm, width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md }}
    >
      <Feather name="chevron-left" size={24} color={t.text} />
    </Tappable>
  );
}
