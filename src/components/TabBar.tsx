import type { BottomTabBarProps } from 'expo-router/tabs';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { surface, Tappable } from '@/components/ui';
import { font, spacing, strokeWidth, useTheme } from '@/constants/theme';

/** Layar detail tersembunyi -> tab yang ditandai aktif. Dipakai juga oleh Sidebar. */
export const PARENT: Record<string, string> = { budget: 'index', 'group/[id]': 'groups' };

/**
 * Tab bawah (compact/medium): kartu putih melayang bertepi tebal; tab aktif = pil kuning bertepi tebal.
 */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index].name;
  return (
    <View style={{ backgroundColor: t.bg, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.md) }}>
      <View
        accessibilityRole="tablist"
        style={[surface(t, t.card, 4, 28), { flexDirection: 'row', padding: 6, gap: 4, maxWidth: 600, width: '100%', alignSelf: 'center' }]}
      >
        {state.routes.map((route) => {
          const { options } = descriptors[route.key];
          if (StyleSheet.flatten(options.tabBarItemStyle)?.display === 'none') return null;
          const focused = (PARENT[current] ?? current) === route.name;
          const label = options.title ?? route.name;
          const color = focused ? t.onTile : t.muted;
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (current !== route.name && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          };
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
