import { Stack } from 'expo-router';
import { HeaderBack } from '@/components/HeaderBack';
import { headerOptions } from '@/components/headerOptions';
import { useBreakpoint, useTheme } from '@/constants/theme';

/**
 * Tab Beranda: Beranda lalu Budget dalam satu stack, agar tab bawah/sidebar tetap tampil di Budget dan tab Beranda tetap aktif.
 * (Expo Router 58 mengalihkan layar tab tersembunyi `href: null` ke tab pertama, jadi Budget tidak lagi menjadi tab tersembunyi.)
 */
export default function HomeStack() {
  const t = useTheme();
  const expanded = useBreakpoint() === 'expanded';
  return (
    <Stack screenOptions={{ ...headerOptions(t), contentStyle: { backgroundColor: t.bg } }}>
      <Stack.Screen name="index" options={{ title: 'Beranda', headerShown: false }} />
      {/* Layar lebar: judul ada di isi dan navigasi di sidebar, jadi header disembunyikan. */}
      <Stack.Screen
        name="budget"
        options={{ title: 'Budget', headerShown: !expanded, headerBackVisible: false, headerLeft: () => <HeaderBack fallback="/" /> }}
      />
    </Stack>
  );
}
