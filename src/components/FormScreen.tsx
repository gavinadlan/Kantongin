import Feather from '@expo/vector-icons/Feather';
import { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { H1, Screen, surface, Tappable, useEscapeKey } from '@/components/ui';
import { spacing, useBreakpoint, useTheme } from '@/constants/theme';

/**
 * Kerangka form di luar shell (Catat transaksi, Pengeluaran bersama): kolom 560 di tengah, jarak atas lega.
 * Di web header modal bawaan disembunyikan; judul tampil di isi dengan tombol Tutup, dan Escape menutup form.
 */
export function FormScreen({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useTheme();
  const bp = useBreakpoint();
  const web = Platform.OS === 'web';
  useEscapeKey(web ? onClose : null);
  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: bp === 'compact' ? spacing.lg : spacing.xl,
            paddingTop: bp === 'expanded' ? spacing.xxxl : web ? spacing.xl : spacing.lg,
            paddingBottom: spacing.xxxl,
            gap: spacing.lg,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {web && (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, marginBottom: spacing.sm }}>
              <H1 style={{ flex: 1 }}>{title}</H1>
              <Tappable
                accessibilityLabel="Tutup"
                onPress={onClose}
                style={[surface(t, t.card, 3, 22), { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }]}
              >
                <Feather name="x" size={22} color={t.text} />
              </Tappable>
            </View>
          )}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
