import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { formatRupiah } from '@/lib/money';
import {
  bodyRoleFor,
  font,
  layout,
  radius,
  spacing,
  Theme,
  useBreakpoint,
  useReducedMotion,
  useTheme,
} from '@/constants/theme';

// Komponen dasar. Arah desain: docs/DESIGN.md (tanpa bayangan dan gradasi, radius sesuai tingkat,
// tosca hanya untuk progres utama dan cincin fokus).

/** Cincin fokus keyboard di web (2 px tosca, >= 3:1 di kertas dan lembar). */
function focusRing(focused: boolean | undefined, t: Theme): ViewStyle | null {
  if (!focused || Platform.OS !== 'web') return null;
  return { outlineStyle: 'solid', outlineWidth: 2, outlineColor: t.accent, outlineOffset: 2 };
}

/**
 * Umpan balik tekan singkat (opacity + skala 0,98, transisi 100 ms di web; tanpa skala bila "kurangi gerakan")
 * dan cincin fokus. Dipakai Button, Chip, dan Tappable.
 */
function usePressStyle() {
  const t = useTheme();
  const reduce = useReducedMotion();
  return (state: unknown): StyleProp<ViewStyle> => {
    const s = state as { pressed: boolean; focused?: boolean };
    const web = Platform.OS === 'web' && !reduce ? ({ transitionProperty: 'transform, opacity', transitionDuration: '100ms' } as ViewStyle) : null;
    return [{ opacity: s.pressed ? 0.85 : 1, transform: [{ scale: s.pressed && !reduce ? 0.98 : 1 }] }, web, focusRing(s.focused, t)];
  };
}

/** Area yang bisa diketuk (baris daftar) dengan umpan balik tekan dan cincin fokus. */
export function Tappable({
  children,
  style,
  ...props
}: Omit<PressableProps, 'style' | 'children'> & { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const press = usePressStyle();
  return (
    <Pressable accessibilityRole="button" {...props} style={(state) => [style, press(state)]}>
      {children}
    </Pressable>
  );
}

/**
 * true di dalam (tabs) saat sidebar tampil (expanded). Disetel app/(tabs)/_layout.tsx.
 * Layar di luar shell (form, login, gabung grup) tidak punya sidebar, jadi isinya ditaruh di tengah.
 */
export const ShellContext = createContext(false);

/**
 * Kolom isi.
 * - compact: penuh.
 * - di dalam shell + expanded: rata kiri di samping sidebar (600, atau 1040 bila `wide`).
 * - lainnya (medium, atau di luar shell): di tengah; 600 di dalam shell, 560 di luar shell, 1040 bila `wide`,
 *   atau `maxWidth` bila diberikan (mis. login 440).
 */
export function Screen({
  children,
  style,
  wide,
  maxWidth: maxOverride,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  wide?: boolean;
  maxWidth?: number;
}) {
  const t = useTheme();
  const bp = useBreakpoint();
  const inShell = useContext(ShellContext);
  const besideSidebar = inShell && bp === 'expanded';
  const columnMax = maxOverride ?? (inShell ? layout.columnMax : layout.formMax);
  const maxWidth = bp === 'compact' ? undefined : wide && bp === 'expanded' ? layout.wideMax : columnMax;
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View
        style={[
          {
            flex: 1,
            width: '100%',
            maxWidth,
            alignSelf: besideSidebar ? 'flex-start' : 'center',
            marginLeft: besideSidebar ? spacing.xl : 0,
          },
          style,
        ]}
      >
        {children}
      </View>
    </View>
  );
}

/** Di web: jalankan `handler` saat Escape ditekan (mis. menutup form atau membatalkan pengedit). */
export function useEscapeKey(handler: (() => void) | null) {
  useEffect(() => {
    if (Platform.OS !== 'web' || !handler) return;
    const target = globalThis as unknown as {
      addEventListener: (type: string, fn: (e: { key: string }) => void) => void;
      removeEventListener: (type: string, fn: (e: { key: string }) => void) => void;
    };
    const onKey = (e: { key: string }) => {
      if (e.key === 'Escape') handler();
    };
    target.addEventListener('keydown', onKey);
    return () => target.removeEventListener('keydown', onKey);
  }, [handler]);
}

/** Isian berpasangan: sebaris di lebar >= 640, bertumpuk di compact. Tiap anak dapat lebar sama. */
export function FieldRow({ children }: { children: ReactNode }) {
  const bp = useBreakpoint();
  if (bp === 'compact') return <View style={{ gap: spacing.lg }}>{children}</View>;
  const items = Array.isArray(children) ? children : [children];
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md }}>
      {items.map((child, i) => (
        <View key={i} style={{ flex: 1, minWidth: 0 }}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** Rangka sederhana saat memuat (tanpa animasi): beberapa garis abu-abu. */
export function Placeholder({ rows = 3 }: { rows?: number }) {
  const t = useTheme();
  return (
    <View accessibilityLabel="Memuat" style={{ gap: spacing.lg }}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ gap: spacing.sm }}>
          <View style={{ height: 14, width: '45%', borderRadius: radius.sm, backgroundColor: t.chip }} />
          <View style={{ height: 4, width: '100%', borderRadius: radius.pill, backgroundColor: t.chip }} />
        </View>
      ))}
    </View>
  );
}

/**
 * Dua kolom di expanded (kiri: hero, lengket saat digulir di web; kanan: sisanya); satu kolom berurutan di compact/medium.
 */
export function Columns({ left, right }: { left: ReactNode; right: ReactNode }) {
  const bp = useBreakpoint();
  if (bp !== 'expanded') {
    return (
      <View style={{ gap: spacing.xl }}>
        {left}
        {right}
      </View>
    );
  }
  const sticky = Platform.OS === 'web' ? ({ position: 'sticky', top: spacing.xl } as unknown as ViewStyle) : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xxxl }}>
      <View style={[{ width: layout.heroColumn, gap: spacing.xl }, sticky]}>{left}</View>
      <View style={{ flex: 1, minWidth: 0, gap: spacing.xl }}>{right}</View>
    </View>
  );
}

/** Kartu datar bertepi garis tipis. Untuk hal utama layar pakai `HeroCard`. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View
      style={[
        { backgroundColor: t.card, borderRadius: radius.lg, padding: spacing.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: t.border },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * Kartu hero berbentuk balon chat (radius 24 + ekor kecil di kiri bawah, seperti logo). Satu-satunya elemen dekoratif.
 * `coin`: satu titik Kuning Koin di dekat ekor, hanya bila layar tidak punya progres budget.
 * Inset kiri teks = spacing.inset, sama dengan bagian (Section) di bawahnya.
 */
export function HeroCard({ children, style, coin }: { children: ReactNode; style?: StyleProp<ViewStyle>; coin?: boolean }) {
  const t = useTheme();
  const tail = 18;
  return (
    <View style={{ marginBottom: tail / 2 + 2 }}>
      <View
        style={[
          {
            backgroundColor: t.card,
            borderRadius: radius.xl,
            paddingHorizontal: spacing.inset,
            paddingVertical: spacing.xl,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: t.border,
          },
          style,
        ]}
      >
        {children}
      </View>
      {/* Ekor balon: persegi berputar 45 derajat; tepi atasnya tertutup kartu, hanya ujung bawah yang terlihat. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: spacing.xl + 4,
          bottom: -tail / 2 + 1,
          width: tail,
          height: tail,
          backgroundColor: t.card,
          borderRightWidth: StyleSheet.hairlineWidth,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderColor: t.border,
          transform: [{ rotate: '45deg' }],
        }}
      />
      {coin ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: spacing.xl + tail + 18, bottom: -tail / 2 - 2, width: 8, height: 8, borderRadius: 4, backgroundColor: t.coin }}
        />
      ) : null}
    </View>
  );
}

/** Angka utama layar (44 px, Poppins, angka tabular). */
export function Display({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return (
    <Text
      style={[
        { color: t.text, fontSize: 44, lineHeight: 48, letterSpacing: -1, fontVariant: ['tabular-nums'] },
        font('display'),
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/**
 * Jumlah uang: prefiks "Rp" sekitar 55% ukuran dengan bobot lebih ringan, sejajar baseline; digit tabular.
 * `size` 44 untuk angka utama (Poppins), lainnya Inter tebal.
 */
export function Money({ value, size = 15, color, style }: { value: number; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  const text = formatRupiah(value);
  const negative = text.startsWith('-');
  const digits = text.replace(/^-?Rp/, '');
  const big = size >= 28;
  return (
    <Text
      accessibilityLabel={text}
      style={[
        { color: color ?? t.text, fontSize: size, lineHeight: Math.round(size * (big ? 1.1 : 1.45)), letterSpacing: big ? -1 : 0, fontVariant: ['tabular-nums'] },
        font(big ? 'display' : 'semibold'),
        style,
      ]}
    >
      {negative ? '-' : ''}
      <Text style={[{ fontSize: Math.round(size * 0.55), letterSpacing: 0 }, font('medium')]}>Rp</Text>
      {digits}
    </Text>
  );
}

/** Judul layar (28 px). */
export function H1({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={[{ color: t.text, fontSize: 28, lineHeight: 32, letterSpacing: -0.5 }, font('display'), style]}>
      {children}
    </Text>
  );
}

/** Judul bagian (18 px). */
export function Heading({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={[{ color: t.text, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 }, font('display'), style]}>
      {children}
    </Text>
  );
}

/** Label isian form (13 px, sentence case). */
export function Label({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={[{ color: t.muted, fontSize: 13, lineHeight: 18, marginBottom: spacing.xs }, font('medium')]}>{children}</Text>;
}

/**
 * Teks isi (Inter 15 px). fontWeight di `style` dipetakan ke berkas Inter yang sesuai agar tidak ditebalkan palsu.
 * Angka selalu tabular agar jumlah uang rata.
 */
export function Body({
  children,
  muted,
  style,
  selectable,
}: {
  children: ReactNode;
  muted?: boolean;
  style?: StyleProp<TextStyle>;
  selectable?: boolean;
}) {
  const t = useTheme();
  const { fontWeight, ...rest } = StyleSheet.flatten(style) ?? {};
  const size = rest.fontSize ?? 15;
  return (
    <Text
      selectable={selectable}
      style={[
        { color: muted ? t.muted : t.text, fontSize: 15, lineHeight: Math.round(size * 1.45), fontVariant: ['tabular-nums'] },
        rest,
        font(bodyRoleFor(fontWeight)),
      ]}
    >
      {children}
    </Text>
  );
}

export function Button({
  title,
  onPress,
  loading,
  disabled,
  variant = 'primary',
  danger,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** ghost: bergaris tepi; text: tanpa garis tepi (aksi sekunder di samping tombol utama). */
  variant?: 'primary' | 'ghost' | 'text';
  /** Teks merah untuk aksi yang menghapus (mis. "Hapus budget"). */
  danger?: boolean;
}) {
  const t = useTheme();
  const press = usePressStyle();
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={(state) => [
        {
          backgroundColor: primary ? t.primary : 'transparent',
          borderWidth: variant === 'ghost' ? 1 : 0,
          borderColor: t.lineStrong,
          borderRadius: radius.md,
          minHeight: 48,
          paddingHorizontal: variant === 'text' ? spacing.md : spacing.lg,
          alignItems: 'center',
          justifyContent: 'center',
        },
        press(state),
        disabled ? { opacity: 0.45 } : null,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? t.primaryText : t.text} />
      ) : (
        <Text style={[{ color: primary ? t.primaryText : danger ? t.expense : t.text, fontSize: 16, lineHeight: 22 }, font('semibold')]}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

/** Tombol konfirmasi + Batal berdampingan. Pengganti Alert.alert, yang tidak tampil di web. */
export function ConfirmButtons({
  title,
  cancelTitle = 'Batal',
  onConfirm,
  onCancel,
  loading,
}: {
  title: string;
  cancelTitle?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <View style={{ flex: 1 }}>
        <Button title={title} onPress={onConfirm} loading={loading} />
      </View>
      <View style={{ flex: 1 }}>
        <Button variant="ghost" title={cancelTitle} onPress={onCancel} />
      </View>
    </View>
  );
}

export function Input(props: TextInputProps) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const { fontWeight, ...rest } = StyleSheet.flatten(props.style) ?? {};
  return (
    <TextInput
      placeholderTextColor={t.muted}
      {...props}
      onFocus={(e) => {
        setFocused(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        props.onBlur?.(e);
      }}
      style={[
        {
          backgroundColor: t.card,
          color: t.text,
          borderWidth: 1,
          borderColor: focused ? t.accent : t.lineStrong,
          borderRadius: radius.md,
          paddingHorizontal: spacing.lg,
          paddingVertical: 12,
          fontSize: 16,
          fontVariant: ['tabular-nums'],
        },
        focusRing(focused, t) as TextStyle | null,
        rest,
        font(bodyRoleFor(fontWeight)),
      ]}
    />
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const t = useTheme();
  const press = usePressStyle();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={(state) => [
        {
          backgroundColor: selected ? t.primary : 'transparent',
          borderWidth: 1,
          borderColor: selected ? t.primary : t.lineStrong,
          minHeight: 36,
          justifyContent: 'center',
          paddingHorizontal: 14,
          borderRadius: radius.pill,
          marginRight: spacing.sm,
          marginBottom: spacing.sm,
        },
        press(state),
      ]}
    >
      <Text style={[{ color: selected ? t.primaryText : t.text, fontSize: 14, lineHeight: 20 }, font('medium')]}>{label}</Text>
    </Pressable>
  );
}

/** Layar kosong: satu kalimat ajakan, lalu aksinya. */
export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <View style={{ paddingVertical: spacing.xl, gap: spacing.md }}>
      <Heading>{title}</Heading>
      {hint ? <Body muted>{hint}</Body> : null}
      {action}
    </View>
  );
}

/** Bagian datar tanpa kartu: garis tipis selebar kolom di atas, judul 18 px, lalu isi. Teks sejajar inset kartu hero. */
export function Section({
  title,
  action,
  children,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const t = useTheme();
  return (
    <View
      style={{
        gap: spacing.md,
        paddingTop: spacing.xl,
        paddingHorizontal: spacing.inset,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderColor: t.border,
      }}
    >
      {(title || action) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
          {title ? <Heading>{title}</Heading> : <View />}
          {action}
        </View>
      )}
      {children}
    </View>
  );
}

/** Baris daftar: label di kiri (dengan keterangan opsional di bawahnya), nilai di kanan. */
export function Row({
  label,
  hint,
  value,
  valueColor,
}: {
  label: ReactNode;
  hint?: ReactNode;
  value?: ReactNode;
  valueColor?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md }}>
      <View style={{ flex: 1 }}>
        <Body>{label}</Body>
        {hint ? (
          <Body muted style={{ fontSize: 13 }}>
            {hint}
          </Body>
        ) : null}
      </View>
      {value !== undefined && <Body style={{ fontWeight: '600', color: valueColor }}>{value}</Body>}
    </View>
  );
}

/**
 * Bar progres. `animate`: terisi sekali saat tampil (satu-satunya animasi terencana, lihat DESIGN.md);
 * dilewati bila pengguna mengaktifkan "kurangi gerakan".
 */
export function ProgressBar({
  ratio,
  color,
  animate,
  coin,
  height = 8,
}: {
  ratio: number;
  color?: string;
  animate?: boolean;
  /** Titik Kuning Koin di ujung isian (satu per layar, di progres utama). */
  coin?: boolean;
  height?: number;
}) {
  const t = useTheme();
  const pct = !Number.isFinite(ratio) ? 100 : Math.min(100, Math.max(0, ratio * 100));
  const fill = useRef(new Animated.Value(animate ? 0 : pct)).current;

  useEffect(() => {
    if (!animate) {
      fill.setValue(pct);
      return;
    }
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((reduce) => {
        if (!active) return;
        if (reduce) fill.setValue(pct);
        else Animated.timing(fill, { toValue: pct, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
      });
    return () => {
      active = false;
    };
  }, [pct, animate, fill]);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
      style={{ height, borderRadius: radius.pill, backgroundColor: t.chip, overflow: 'hidden' }}
    >
      <Animated.View
        style={{
          height,
          width: fill.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
          borderRadius: radius.pill,
          backgroundColor: color ?? t.accent,
          alignItems: 'flex-end',
        }}
      >
        {coin ? <View style={{ width: height, height, borderRadius: height / 2, backgroundColor: t.coin }} /> : null}
      </Animated.View>
    </View>
  );
}
