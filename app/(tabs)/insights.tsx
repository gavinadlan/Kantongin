import { ScrollView, View } from 'react-native';
import { Body, Card, H1, Heading, IconBadge, Screen } from '@/components/ui';
import { spacing, useBreakpoint, useTheme } from '@/constants/theme';

/**
 * FASE 4 (lihat docs/PRD): insight bulanan dan saran hemat.
 * Rencana: Edge Function `generate-insights` menghitung angka lewat SQL,
 * lalu model bahasa menulis narasi; hasil disimpan di tabel `insights`.
 */
export default function Insights() {
  const t = useTheme();
  const expanded = useBreakpoint() === 'expanded';
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          padding: expanded ? spacing.xl : spacing.lg,
          paddingTop: expanded ? spacing.xxxl : spacing.lg,
          gap: spacing.xl,
        }}
      >
        {expanded && <H1>Insight</H1>}
        <Card color={t.sky} style={{ flexDirection: 'row', gap: spacing.lg, padding: spacing.inset }}>
          <IconBadge name="bar-chart-2" size={56} />
          <View style={{ flex: 1, minWidth: 0, gap: spacing.xs }}>
            <Heading style={{ color: t.onTile }}>Segera hadir</Heading>
            <Body style={{ color: t.onTileMuted }}>Ringkasan bulanan, deteksi lonjakan, dan saran budget untuk bulan depan.</Body>
          </View>
        </Card>
      </ScrollView>
    </Screen>
  );
}
