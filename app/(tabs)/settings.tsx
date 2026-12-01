import Feather from '@expo/vector-icons/Feather';
import Constants from 'expo-constants';
import { openURL } from 'expo-linking';
import { useRouter } from 'expo-router';
import { ReactNode } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { Body, Button, Card, H1, IconBadge, IconName, Row, Screen, Section, Segmented, Tappable } from '@/components/ui';
import { spacing, useBreakpoint, useTheme } from '@/constants/theme';
import { THEME_MODES } from '@/features/appearance/logic';
import { useAppearance } from '@/features/appearance/store';
import { useAuth } from '@/features/auth/AuthProvider';
import { feedbackMailto } from '@/features/feedback/logic';

// Alamat penerima masukan, diisi di .env. Tanpa nilai, tombol Kirim masukan tidak tampil.
const FEEDBACK_EMAIL = process.env.EXPO_PUBLIC_FEEDBACK_EMAIL?.trim() ?? '';
const VERSION = Constants.expoConfig?.version ?? '-';

function MenuRow({ icon, color, label, onPress, danger }: { icon: IconName; color: string; label: string; onPress: () => void; danger?: boolean }) {
  const t = useTheme();
  return (
    <Tappable accessibilityLabel={label} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 }}>
      <IconBadge name={icon} size={40} color={color} />
      <Body style={{ flex: 1, fontWeight: '600', color: danger ? t.expense : t.text }}>{label}</Body>
      <Feather name="chevron-right" size={20} color={t.muted} />
    </Tappable>
  );
}

function Divided({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={{ borderTopWidth: 1, borderColor: t.border, paddingTop: spacing.md, gap: spacing.sm }}>{children}</View>;
}

export default function Settings() {
  const t = useTheme();
  const expanded = useBreakpoint() === 'expanded';
  const router = useRouter();
  const { session, signOut } = useAuth();
  const mode = useAppearance((s) => s.mode);
  const setMode = useAppearance((s) => s.setMode);
  // Gagal membuka aplikasi email cukup diabaikan: alamatnya tampil di bawah tombol.
  const sendFeedback = () =>
    openURL(feedbackMailto(FEEDBACK_EMAIL, { version: VERSION, platform: `${Platform.OS} ${Platform.Version ?? ''}`.trim() })).catch(() => {});
  const fullName: unknown = session?.user.user_metadata?.full_name;
  const name = typeof fullName === 'string' ? fullName.trim() : '';
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          padding: expanded ? spacing.xl : spacing.lg,
          paddingTop: expanded ? spacing.xxxl : spacing.lg,
          gap: spacing.xl,
        }}
      >
        {expanded && <H1>Pengaturan</H1>}
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
          <IconBadge name="user" size={56} color={t.aqua} />
          <View style={{ flex: 1, minWidth: 0 }}>
            {name ? <Body style={{ fontWeight: '600', fontSize: 18 }}>{name}</Body> : null}
            <Body muted={!!name}>{session?.user.email}</Body>
          </View>
        </Card>

        <Section title="Tampilan">
          <Segmented label="Tampilan" options={THEME_MODES} value={mode} onChange={setMode} />
          <Body muted style={{ fontSize: 13 }}>
            {mode === 'system' ? 'Mengikuti mode terang atau gelap di perangkat Anda.' : 'Berlaku di perangkat ini saja.'}
          </Body>
        </Section>

        <Section title="Aplikasi">
          <MenuRow icon="pie-chart" color={t.mint} label="Atur budget" onPress={() => router.push('/budget')} />
          {FEEDBACK_EMAIL ? (
            <Divided>
              <MenuRow icon="message-circle" color={t.aqua} label="Kirim masukan" onPress={sendFeedback} />
              <Body muted selectable style={{ fontSize: 13 }}>
                Membuka aplikasi email. Bila tidak terbuka, kirim ke {FEEDBACK_EMAIL}.
              </Body>
            </Divided>
          ) : null}
          <Divided>
            <Row label="Versi" value={VERSION} />
          </Divided>
        </Section>

        <Section title="Akun">
          <MenuRow icon="trash-2" color={t.peach} label="Hapus akun" danger onPress={() => router.push('/account/delete')} />
        </Section>

        <Button variant="ghost" danger title="Keluar" onPress={signOut} />
      </ScrollView>
    </Screen>
  );
}
