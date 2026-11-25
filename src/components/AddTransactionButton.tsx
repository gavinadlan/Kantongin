import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { StyleProp, ViewStyle } from 'react-native';
import { surface, Tappable } from '@/components/ui';
import { useTheme } from '@/constants/theme';

/** Tombol "+" kuning bulat: di header Transaksi (compact/medium, 40 px agar muat di header iOS), melayang di layar lebar. */
export function AddTransactionButton({ size = 40, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const router = useRouter();
  return (
    <Tappable
      accessibilityLabel="Catat transaksi"
      hitSlop={4}
      onPress={() => router.push('/transaction/new')}
      style={[surface(t, t.yellow, 3, size / 2), { width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}
    >
      <Feather name="plus" size={Math.round(size * 0.5)} color={t.onTile} />
    </Tappable>
  );
}
