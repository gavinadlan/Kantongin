import { View } from 'react-native';
import { Body, ProgressBar } from '@/components/ui';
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

/** Satu baris budget: nama, terpakai/budget, bar progres, dan kalimat status. */
export function BudgetBar(props: Props) {
  const t = useTheme();
  const color = levelColor(props.level, t);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Body style={{ fontWeight: '600', flexShrink: 1 }}>{props.name}</Body>
        <Body muted style={{ fontSize: 13 }}>
          {formatRupiah(props.spent)} dari {formatRupiah(props.budget)}
        </Body>
      </View>
      <ProgressBar ratio={props.ratio} color={color} height={4} />
      <Body style={{ fontSize: 13, color: props.level === 'ok' ? t.muted : color }}>{statusText(props)}</Body>
    </View>
  );
}
