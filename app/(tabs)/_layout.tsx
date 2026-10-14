import Feather from '@expo/vector-icons/Feather';
import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, ColorValue, View } from 'react-native';
import { Sidebar } from '@/components/Sidebar';
import { font, useBreakpoint, useTheme } from '@/constants/theme';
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

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
        <ActivityIndicator color={t.text} />
      </View>
    );
  }
  if (!session) return <Redirect href="/login" />;

  return (
    <Tabs
      tabBar={expanded ? (props) => <Sidebar {...props} /> : undefined}
      screenOptions={{
        tabBarPosition: expanded ? 'left' : 'bottom',
        tabBarActiveTintColor: t.text,
        tabBarInactiveTintColor: t.muted,
        tabBarLabelStyle: { ...font('medium'), fontSize: 11 },
        tabBarStyle: { backgroundColor: t.bg, borderTopColor: t.border },
        headerStyle: { backgroundColor: t.bg },
        headerShadowVisible: false,
        headerTintColor: t.text,
        headerTitleStyle: { ...font('display'), fontSize: 18 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Beranda', headerShown: false, tabBarIcon: icon('home') }} />
      <Tabs.Screen name="transactions" options={{ title: 'Transaksi', tabBarIcon: icon('list') }} />
      {/* Layar lebar: judul sudah ada di isi (H1) dan nama menu di sidebar. */}
      <Tabs.Screen name="groups" options={{ title: 'Patungan', headerShown: !expanded, tabBarIcon: icon('users') }} />
      <Tabs.Screen name="insights" options={{ title: 'Insight', tabBarIcon: icon('bar-chart-2') }} />
      <Tabs.Screen name="settings" options={{ title: 'Pengaturan', tabBarIcon: icon('settings') }} />
    </Tabs>
  );
}
