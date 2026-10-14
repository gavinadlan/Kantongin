// Impor per ketebalan agar bundle hanya membawa lima berkas font yang dipakai, bukan seluruh keluarga.
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Poppins_600SemiBold } from '@expo-google-fonts/poppins/600SemiBold';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { font, setFontsLoaded, useTheme } from '@/constants/theme';

export default function RootLayout() {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30 * 1000 } } }),
  );
  const t = useTheme();
  const [loaded, error] = useFonts({ Poppins_600SemiBold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  // Jangan menunggu font selamanya (mis. web lambat): setelah 3 detik pakai font sistem.
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setGaveUp(true), 3000);
    return () => clearTimeout(timer);
  }, []);

  if (!loaded && !error && !gaveUp) return null;
  setFontsLoaded(loaded && !error);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={client}>
        <AuthProvider>
          <StatusBar style="auto" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: t.bg },
              headerShadowVisible: false,
              headerTintColor: t.text,
              headerTitleStyle: { ...font('display'), fontSize: 18 },
              contentStyle: { backgroundColor: t.bg },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
            <Stack.Screen name="transaction/new" options={{ presentation: 'modal', title: 'Catat transaksi' }} />
            <Stack.Screen name="budget/index" options={{ title: 'Budget' }} />
            <Stack.Screen name="group/[id]" options={{ title: 'Grup' }} />
            <Stack.Screen name="group/new-expense" options={{ presentation: 'modal', title: 'Pengeluaran bersama' }} />
            <Stack.Screen name="group/join/[code]" options={{ title: 'Gabung grup' }} />
          </Stack>
        </AuthProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
