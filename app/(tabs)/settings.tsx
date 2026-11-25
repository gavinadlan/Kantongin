import Feather from '@expo/vector-icons/Feather';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { Body, Button, Card, H1, IconBadge, Row, Screen, Section, Segmented, Tappable } from '@/components/ui';
import { spacing, useBreakpoint, useTheme } from '@/constants/theme';
import { THEME_MODES } from '@/features/appearance/logic';
import { useAppearance } from '@/features/appearance/store';
import { useAuth } from '@/features/auth/AuthProvider';

export default function Settings() {
  const t = useTheme();
  const expanded = useBreakpoint() === 'expanded';
  const router = useRouter();
  const { session, signOut } = useAuth();
  const mode = useAppearance((s) => s.mode);
  const setMode = useAppearance((s) => s.setMode);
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
          <Tappable
            accessibilityLabel="Atur budget"
            onPress={() => router.push('/budget')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 }}
          >
            <IconBadge name="pie-chart" size={40} color={t.mint} />
            <Body style={{ flex: 1, fontWeight: '600' }}>Atur budget</Body>
            <Feather name="chevron-right" size={20} color={t.muted} />
          </Tappable>
          <View style={{ borderTopWidth: 1, borderColor: t.border, paddingTop: spacing.md }}>
            <Row label="Versi" value={Constants.expoConfig?.version ?? '-'} />
          </View>
        </Section>

        <Button variant="ghost" danger title="Keluar" onPress={signOut} />
      </ScrollView>
    </Screen>
  );
}
