import Feather from '@expo/vector-icons/Feather';
import { Redirect, Tabs, usePathname } from 'expo-router';
import { ActivityIndicator, ColorValue, View } from 'react-native';
import { AddTransactionButton } from '@/components/AddTransactionButton';
import { HeaderBack } from '@/components/HeaderBack';
import { Sidebar } from '@/components/Sidebar';
import { TabBar } from '@/components/TabBar';
import { ShellContext } from '@/components/ui';
import { font, spacing, useBreakpoint, useTheme } from '@/constants/theme';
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
          headerStyle: { backgroundColor: t.bg },
          headerShadowVisible: false,
          headerTintColor: t.text,
          headerTitleStyle: { ...font('displayBold'), fontSize: 20 },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Beranda', headerShown: false, tabBarIcon: icon('home') }} />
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
        <Tabs.Screen name="groups" options={{ title: 'Patungan', headerShown: !expanded, tabBarIcon: icon('users') }} />
        <Tabs.Screen name="insights" options={{ title: 'Insight', headerShown: !expanded, tabBarIcon: icon('bar-chart-2') }} />
        <Tabs.Screen name="settings" options={{ title: 'Pengaturan', headerShown: !expanded, tabBarIcon: icon('settings') }} />
        {/* Layar detail di dalam shell, tersembunyi dari tab bar: sidebar tetap tampil di expanded, tab bawah di compact.
            Di expanded judul ada di isi dan navigasi di sidebar, jadi header disembunyikan. */}
        <Tabs.Screen
          name="budget"
          options={{
            href: null,
            title: 'Budget',
            headerShown: !expanded,
            headerLeft: () => <HeaderBack fallback="/" />,
            tabBarIcon: icon('pie-chart'),
          }}
        />
        <Tabs.Screen
          name="group/[id]"
          options={{
            href: null,
            title: 'Grup',
            headerShown: !expanded,
            headerLeft: () => <HeaderBack fallback="/groups" />,
            tabBarIcon: icon('users'),
          }}
        />
      </Tabs>
    </ShellContext.Provider>
  );
}
