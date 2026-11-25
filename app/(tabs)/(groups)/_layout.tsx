import { Stack } from 'expo-router';
import { HeaderBack } from '@/components/HeaderBack';
import { headerOptions } from '@/components/headerOptions';
import { useBreakpoint, useTheme } from '@/constants/theme';

/** Tab Patungan: daftar grup lalu detail grup dalam satu stack (alasan: lihat app/(tabs)/(home)/_layout.tsx). */
export default function GroupsStack() {
  const t = useTheme();
  const expanded = useBreakpoint() === 'expanded';
  return (
    <Stack screenOptions={{ ...headerOptions(t), contentStyle: { backgroundColor: t.bg } }}>
      <Stack.Screen name="groups" options={{ title: 'Patungan', headerShown: !expanded }} />
      <Stack.Screen
        name="group/[id]"
        options={{ title: 'Grup', headerShown: !expanded, headerBackVisible: false, headerLeft: () => <HeaderBack fallback="/groups" /> }}
      />
    </Stack>
  );
}
