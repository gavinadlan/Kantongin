import { font, Theme } from '@/constants/theme';

/**
 * Gaya header bersama untuk Tabs dan Stack di dalam tab. `backgroundColor` wajib diisi: di iOS dengan Liquid Glass,
 * Expo Router 58 membuat header transparan bila latar tidak disetel. Font juga harus disetel karena header 58 memakai font sistem.
 */
export function headerOptions(t: Theme) {
  return {
    headerStyle: { backgroundColor: t.bg },
    headerShadowVisible: false,
    headerTintColor: t.text,
    headerTitleStyle: { ...font('displayBold'), fontSize: 20 },
  } as const;
}
