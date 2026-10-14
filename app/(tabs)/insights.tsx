import { Card, EmptyState, Screen } from '@/components/ui';
import { spacing } from '@/constants/theme';

/**
 * FASE 4 (lihat docs/PRD): insight bulanan dan saran hemat.
 * Rencana: Edge Function `generate-insights` menghitung angka lewat SQL,
 * lalu model bahasa menulis narasi; hasil disimpan di tabel `insights`.
 */
export default function Insights() {
  return (
    <Screen style={{ padding: spacing.lg }}>
      <Card>
        <EmptyState title="Insight segera hadir" hint="Ringkasan bulanan, deteksi lonjakan, dan saran budget untuk bulan depan." />
      </Card>
    </Screen>
  );
}
