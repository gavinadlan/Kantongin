import { View } from 'react-native';
import { Body, Money, ProgressBar } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { formatRupiah } from '@/lib/money';
import { BudgetLevel, statusText } from './logic';

interface Props {
  name: string;
  budget: number;
  spent: number;
  remaining: number;
  ratio: number;
  level: BudgetLevel;
  /** Di atas kartu berwarna: semua teks tinta (onTile). */
  onTile?: boolean;
}

export function levelColor(level: BudgetLevel, t: ReturnType<typeof useTheme>): string {
  if (level === 'over') return t.expense;
  if (level === 'warning') return t.warn;
  // Tinta, bukan aksen biru: aksen hanya untuk satu progres utama per layar (docs/DESIGN.md).
  return t.text;
}

/** Satu baris budget: nama dan jumlah terpakai, bar 12 px, lalu status dan batas budget (13 px). */
export function BudgetBar(props: Props) {
  const t = useTheme();
  const color = levelColor(props.level, t);
  const ink = props.onTile ? t.onTile : undefined;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <Body style={{ fontWeight: '600', flexShrink: 1, color: ink }}>{props.name}</Body>
        <Money value={props.spent} color={ink} />
      </View>
      {/* Di kartu peach: isi tinta, karena merah mode gelap kurang kontras di atas peach. */}
      <ProgressBar ratio={props.ratio} color={ink ?? color} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Body style={{ fontSize: 13, fontWeight: props.onTile ? '600' : undefined, color: ink ?? (props.level === 'ok' ? t.muted : color) }}>{statusText(props)}</Body>
        <Body style={{ fontSize: 13, color: props.onTile ? t.onTileMuted : t.muted }}>
          dari {formatRupiah(props.budget)}
        </Body>
      </View>
    </View>
  );
}
