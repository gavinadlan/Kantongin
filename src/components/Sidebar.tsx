import type { BottomTabBarProps } from 'expo-router/tabs';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { Tappable } from '@/components/ui';
import { font, layout, radius, spacing, useTheme } from '@/constants/theme';

/** Layar detail tersembunyi -> menu yang ditandai aktif. */
const PARENT: Record<string, string> = { budget: 'index', 'group/[id]': 'groups' };

/**
 * Navigasi kiri untuk layar lebar (expanded): logo di atas, lalu menu vertikal.
 * Menu aktif: teks Tinta tebal + penanda tosca tipis di sisi kiri (bukan blok warna).
 */
export function Sidebar({ state, descriptors, navigation }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        width: layout.sidebar,
        backgroundColor: t.bg,
        borderRightWidth: StyleSheet.hairlineWidth,
        borderColor: t.border,
        paddingTop: insets.top + spacing.xl,
        paddingHorizontal: spacing.md,
        gap: spacing.xs,
      }}
    >
      <View style={{ marginBottom: spacing.xl }}>
        <BrandMark size={132} />
      </View>
      {state.routes.map((route) => {
        const { options } = descriptors[route.key];
        // Layar tersembunyi (href: null) tidak tampil di menu; menu induknya yang aktif.
        if (StyleSheet.flatten(options.tabBarItemStyle)?.display === 'none') return null;
        const current = state.routes[state.index].name;
        const focused = (PARENT[current] ?? current) === route.name;
        const label = options.title ?? route.name;
        const color = focused ? t.text : t.muted;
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
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              minHeight: 44,
              paddingHorizontal: spacing.md,
              borderRadius: radius.md,
            }}
          >
            <View
              style={{
                position: 'absolute',
                left: 0,
                top: 10,
                bottom: 10,
                width: 3,
                borderRadius: 2,
                backgroundColor: focused ? t.accent : 'transparent',
              }}
            />
            {options.tabBarIcon?.({ focused, color, size: 22 })}
            <Text style={[{ color, fontSize: 15, lineHeight: 20 }, font(focused ? 'semibold' : 'medium')]}>{label}</Text>
          </Tappable>
        );
      })}
    </View>
  );
}
