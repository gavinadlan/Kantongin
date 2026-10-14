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
}

export function levelColor(level: BudgetLevel, t: ReturnType<typeof useTheme>): string {
  if (level === 'over') return t.expense;
  if (level === 'warning') return t.warn;
  // Tinta, bukan tosca: tosca hanya untuk satu progres utama per layar (docs/DESIGN.md).
  return t.text;
}

/** Satu baris budget: nama dan jumlah terpakai, bar tipis 4 px, lalu status dan batas budget (13 px). */
export function BudgetBar(props: Props) {
  const t = useTheme();
  const color = levelColor(props.level, t);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <Body style={{ fontWeight: '600', flexShrink: 1 }}>{props.name}</Body>
        <Money value={props.spent} />
      </View>
      <ProgressBar ratio={props.ratio} color={color} height={4} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Body style={{ fontSize: 13, color: props.level === 'ok' ? t.muted : color }}>{statusText(props)}</Body>
        <Body muted style={{ fontSize: 13 }}>
          dari {formatRupiah(props.budget)}
        </Body>
      </View>
    </View>
  );
}
