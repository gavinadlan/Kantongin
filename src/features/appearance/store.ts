import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { parseThemeMode, ThemeMode } from './logic';

interface AppearanceState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

/** Pilihan tampilan, tersimpan di perangkat (AsyncStorage; di web localStorage). Bukan data keuangan. */
export const useAppearance = create<AppearanceState>()(
  persist(
    (set) => ({
      mode: 'system',
      setMode: (mode) => set({ mode }),
    }),
    {
      name: 'kantongin-appearance',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ mode: s.mode }),
      merge: (persisted, current) => ({ ...current, mode: parseThemeMode((persisted as { mode?: unknown } | undefined)?.mode) }),
    },
  ),
);
