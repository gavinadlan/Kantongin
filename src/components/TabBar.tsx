import type { BottomTabBarProps } from 'expo-router/tabs';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { surface, Tappable } from '@/components/ui';
import { font, spacing, strokeWidth, useTheme } from '@/constants/theme';

/**
 * Tekan tab (Expo Router 58: `emitter` + `navigateToTab`, bukan `navigation`). Event `tabPress` tetap dikirim agar stack di
 * dalam tab kembali ke layar pertamanya saat tab yang sedang aktif ditekan lagi. Dipakai juga oleh Sidebar.
 */
export function pressTab({ emitter, navigateToTab }: Pick<BottomTabBarProps, 'emitter' | 'navigateToTab'>, routeKey: string, focused: boolean) {
  const event = emitter.emit({ type: 'tabPress', target: routeKey, canPreventDefault: true });
  if (!focused && !event.defaultPrevented) navigateToTab(routeKey);
}

/**
 * Tab bawah (compact/medium): kartu putih melayang bertepi tebal; tab aktif = pil kuning bertepi tebal.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: t.bg, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.md) }}>
      <View
        accessibilityRole="tablist"
        style={[surface(t, t.card, 4, 28), { flexDirection: 'row', padding: 6, gap: 4, maxWidth: 600, width: '100%', alignSelf: 'center' }]}
      >
        {/* state.routes hanya berisi tab yang tampil; layar detail ada di stack dalam tab, jadi tab induknya aktif. */}
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = index === state.index;
          const label = options.title ?? route.name;
          const color = focused ? t.onTile : t.muted;
          const onPress = () => pressTab({ emitter, navigateToTab }, route.key, focused);
          return (
            <Tappable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              onPress={onPress}
              style={{
                // Lebar mengikuti label, agar "Pengaturan" tidak terpotong di layar sempit.
                flexGrow: 1,
                flexShrink: 1,
                flexBasis: 'auto',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                minHeight: 56,
                borderRadius: 22,
                backgroundColor: focused ? t.yellow : 'transparent',
                borderWidth: strokeWidth,
                borderColor: focused ? t.onTile : 'transparent',
              }}
            >
              {options.tabBarIcon?.({ focused, color, size: 24 })}
              <Text numberOfLines={1} style={[{ color, fontSize: 11, lineHeight: 14 }, font(focused ? 'semibold' : 'medium')]}>
                {label}
              </Text>
            </Tappable>
          );
        })}
      </View>
    </View>
  );
}
