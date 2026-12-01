// Impor per ketebalan agar bundle hanya membawa enam berkas font yang dipakai, bukan seluruh keluarga.
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Poppins_600SemiBold } from '@expo-google-fonts/poppins/600SemiBold';
import { Poppins_700Bold } from '@expo-google-fonts/poppins/700Bold';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { font, setFontsLoaded, useColorMode, useTheme } from '@/constants/theme';

const web = Platform.OS === 'web';

export default function RootLayout() {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30 * 1000 } } }),
  );
  const t = useTheme();
  const scheme = useColorMode();
  const [loaded, error] = useFonts({ Poppins_600SemiBold, Poppins_700Bold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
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
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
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
            {/* Form: di web judul dan tombol Tutup ada di isi (FormScreen), jadi header modal disembunyikan. */}
            <Stack.Screen name="transaction/new" options={{ presentation: 'modal', title: 'Catat transaksi', headerShown: !web }} />
            <Stack.Screen name="scan/camera" options={{ presentation: 'modal', title: 'Scan struk', headerShown: !web }} />
            <Stack.Screen name="scan/review" options={{ presentation: 'modal', title: 'Periksa struk', headerShown: !web }} />
            <Stack.Screen name="group/new-expense" options={{ presentation: 'modal', title: 'Pengeluaran bersama', headerShown: !web }} />
            <Stack.Screen name="account/delete" options={{ presentation: 'modal', title: 'Hapus akun', headerShown: !web }} />
            <Stack.Screen name="reset-password" options={{ title: 'Kata sandi baru', headerShown: !web }} />
            {/* Logo dan judul "Gabung grup" ada di isi. */}
            <Stack.Screen name="group/join/[code]" options={{ title: 'Gabung grup', headerShown: false }} />
          </Stack>
        </AuthProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
