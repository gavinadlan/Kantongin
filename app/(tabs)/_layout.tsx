import Feather from '@expo/vector-icons/Feather';
import { Redirect, Tabs, usePathname } from 'expo-router';
import { ActivityIndicator, ColorValue, View } from 'react-native';
import { AddTransactionButton } from '@/components/AddTransactionButton';
import { headerOptions } from '@/components/headerOptions';
import { Sidebar } from '@/components/Sidebar';
import { TabBar } from '@/components/TabBar';
import { ShellContext } from '@/components/ui';
import { spacing, useBreakpoint, useTheme } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthProvider';

type IconName = React.ComponentProps<typeof Feather>['name'];
const icon =
  (name: IconName) =>
  ({ color, size }: { color: ColorValue; size: number }) => <Feather name={name} color={color as string} size={size - 2} />;

export default function TabsLayout() {
  const { session, loading } = useAuth();
  const t = useTheme();
  // Layar lebar: sidebar kiri; lainnya tab bawah.
  const expanded = useBreakpoint() === 'expanded';
  const pathname = usePathname();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
        <ActivityIndicator color={t.text} />
      </View>
    );
  }
  // Kembali ke halaman ini setelah masuk (mis. tautan langsung ke /group/<id>).
  if (!session) return <Redirect href={{ pathname: '/login', params: { next: pathname } }} />;

  return (
    <ShellContext.Provider value={expanded}>
      <Tabs
        backBehavior="history"
        tabBar={(props) => (expanded ? <Sidebar {...props} /> : <TabBar {...props} />)}
        screenOptions={{
          tabBarPosition: expanded ? 'left' : 'bottom',
          ...headerOptions(t),
        }}
      >
        {/* Beranda + Budget dan Patungan + detail grup: stack di dalam tab, lihat (home)/_layout.tsx. */}
        <Tabs.Screen name="(home)" options={{ title: 'Beranda', headerShown: false, tabBarIcon: icon('home') }} />
        {/* Layar lebar: judul sudah ada di isi (H1) dan nama menu di sidebar. */}
        <Tabs.Screen
          name="transactions"
          options={{
            title: 'Transaksi',
            headerShown: !expanded,
            headerRight: () => <AddTransactionButton style={{ marginRight: spacing.lg }} />,
            tabBarIcon: icon('list'),
          }}
        />
        <Tabs.Screen name="(groups)" options={{ title: 'Patungan', headerShown: false, tabBarIcon: icon('users') }} />
        <Tabs.Screen name="insights" options={{ title: 'Insight', headerShown: !expanded, tabBarIcon: icon('bar-chart-2') }} />
        <Tabs.Screen name="settings" options={{ title: 'Pengaturan', headerShown: !expanded, tabBarIcon: icon('settings') }} />
      </Tabs>
    </ShellContext.Provider>
  );
}
