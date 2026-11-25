import Feather from '@expo/vector-icons/Feather';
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
import { formatAmountInput, formatRupiah } from '@/lib/money';
import {
  bodyRoleFor,
  font,
  layout,
  radius,
  spacing,
  strokeWidth,
  Theme,
  useBreakpoint,
  useReducedMotion,
  useTheme,
} from '@/constants/theme';

// Komponen dasar. Arah desain: docs/DESIGN.md (garis tepi tebal, bayangan keras tanpa blur, kartu warna cerah,
// tanpa gradasi; aksen biru hanya untuk progres utama dan cincin fokus).

/**
 * Warna cincin fokus di dalam kartu berwarna (diisi Card/HeroCard). Aksen biru hanya >= 3:1 di latar layar dan kartu putih;
 * di atas kartu berwarna dipakai tinta, di atas kartu sapaan putih.
 */
const RingContext = createContext<string | null>(null);

function useFocusRing() {
  const t = useTheme();
  const ring = useContext(RingContext) ?? t.accent;
  /** Cincin fokus keyboard di web (2 px). */
  return (focused: boolean | undefined): ViewStyle | null =>
    focused && Platform.OS === 'web' ? { outlineStyle: 'solid', outlineWidth: 2, outlineColor: ring, outlineOffset: 2 } : null;
}

function RingScope({ color, children }: { color?: string; children: ReactNode }) {
  const t = useTheme();
  if (!color || color === t.card) return <>{children}</>;
  return <RingContext.Provider value={color === t.heroBg ? t.onHero : t.onTile}>{children}</RingContext.Provider>;
}

/** Bayangan keras bergeser ke kanan bawah, tanpa blur (`boxShadow`, didukung native arsitektur baru dan web). */
export function hardShadow(t: Theme, offset = 4): ViewStyle {
  return { boxShadow: `${offset}px ${offset}px 0px 0px ${t.shadow}` } as ViewStyle;
}

/** Permukaan kartu: latar, garis tepi tebal, radius, bayangan keras. */
export function surface(t: Theme, background?: string, offset = 4, r: number = radius.lg): ViewStyle {
  return {
    backgroundColor: background ?? t.card,
    borderRadius: r,
    borderWidth: strokeWidth,
    borderColor: t.outline,
    ...hardShadow(t, offset),
  };
}

/**
 * Umpan balik tekan singkat (opacity + skala 0,98, transisi 100 ms di web; tanpa skala bila "kurangi gerakan")
 * dan cincin fokus. Dipakai Button, Chip, dan Tappable.
 */
function usePressStyle() {
  const ring = useFocusRing();
  const reduce = useReducedMotion();
  return (state: unknown): StyleProp<ViewStyle> => {
    const s = state as { pressed: boolean; focused?: boolean };
    const web = Platform.OS === 'web' && !reduce ? ({ transitionProperty: 'transform, opacity', transitionDuration: '100ms' } as ViewStyle) : null;
    return [{ opacity: s.pressed ? 0.85 : 1, transform: [{ scale: s.pressed && !reduce ? 0.98 : 1 }] }, web, ring(s.focused)];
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

/** Kartu bergaris tepi tebal dengan bayangan keras. `color`: latar kartu (mis. t.mint); teks di atasnya pakai t.onTile. */
export function Card({ children, style, color }: { children: ReactNode; style?: StyleProp<ViewStyle>; color?: string }) {
  const t = useTheme();
  return (
    <View style={[surface(t, color), { padding: spacing.lg }, style]}>
      <RingScope color={color}>{children}</RingScope>
    </View>
  );
}

/** Kartu utama layar (satu per layar): lebih lega, radius 24. */
export function HeroCard({ children, style, color }: { children: ReactNode; style?: StyleProp<ViewStyle>; color?: string }) {
  const t = useTheme();
  return (
    <View style={[surface(t, color, 5, radius.xl), { paddingHorizontal: spacing.inset, paddingVertical: spacing.xl }, style]}>
      <RingScope color={color}>{children}</RingScope>
    </View>
  );
}

export type IconName = React.ComponentProps<typeof Feather>['name'];

/** Ikon garis di dalam lingkaran bertepi tebal: putih (pojok kartu ringkasan) atau `color` (baris daftar). */
export function IconBadge({ name, size = 44, color }: { name: IconName; size?: number; color?: string }) {
  const t = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color ?? t.badge,
        borderWidth: strokeWidth,
        borderColor: t.onTile,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Feather name={name} size={Math.round(size * 0.45)} color={t.onTile} />
    </View>
  );
}

/** Kotak (grup) atau lingkaran (`round`, anggota) inisial bertepi tebal. Warna bergilir menurut `index` (urutan di daftar). */
export function InitialBadge({ name, index, size = 48, round }: { name: string; index: number; size?: number; round?: boolean }) {
  const t = useTheme();
  const colors = [t.yellow, t.aqua, t.sky, t.mint];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: round ? size / 2 : radius.md,
        backgroundColor: colors[index % colors.length],
        borderWidth: strokeWidth,
        borderColor: t.onTile,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Array.from: huruf pertama bisa berupa emoji (dua unit kode). */}
      <Text style={[{ color: t.onTile, fontSize: Math.round(size * 0.45), lineHeight: Math.round(size * 0.6) }, font('displayBold')]}>
        {(Array.from(name.trim())[0] ?? '?').toUpperCase()}
      </Text>
    </View>
  );
}

/**
 * Kartu ringkasan berwarna: judul + ikon di atas, angka besar, keterangan. Teks selalu tinta (`onTile`).
 * `onPress`: seluruh kartu bisa diketuk.
 */
export function Tile({
  title,
  value,
  hint,
  icon,
  color,
  onPress,
  style,
}: {
  title: string;
  value: ReactNode;
  hint?: string;
  icon?: IconName;
  color: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const body = (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.xs }}>
        <Text style={[{ color: t.onTile, fontSize: 14, lineHeight: 20, flexShrink: 1 }, font('semibold')]}>{title}</Text>
        {/* 36 dan jarak 12: judul "Pengeluaran" dan ikon muat sebaris di lebar 360. */}
        {icon ? <IconBadge name={icon} size={36} /> : null}
      </View>
      <View style={{ gap: 2 }}>
        {typeof value === 'string' ? (
          <Text numberOfLines={1} adjustsFontSizeToFit style={[{ color: t.onTile, fontSize: 24, lineHeight: 30 }, font('displayBold')]}>
            {value}
          </Text>
        ) : (
          value
        )}
        {hint ? <Text style={[{ color: t.onTileMuted, fontSize: 13, lineHeight: 18 }, font('medium')]}>{hint}</Text> : null}
      </View>
    </>
  );
  const box: StyleProp<ViewStyle> = [surface(t, color), { padding: spacing.md, gap: spacing.md, justifyContent: 'space-between', minHeight: 132 }, style];
  if (!onPress) return <View style={box}>{body}</View>;
  return (
    <Tappable accessibilityLabel={title} onPress={onPress} style={box}>
      {body}
    </Tappable>
  );
}

/** Pil status kecil: titik warna + teks, latar putih (atau `color`) bertepi tebal. */
export function Pill({ label, dot, color, onPress }: { label: string; dot?: string; color?: string; onPress?: () => void }) {
  const t = useTheme();
  const box: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: color ?? t.badge,
    borderWidth: strokeWidth,
    borderColor: t.onTile,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    minHeight: 34,
  };
  const body = (
    <>
      {dot ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: dot, borderWidth: strokeWidth, borderColor: t.onTile }} /> : null}
      <Text style={[{ color: t.onTile, fontSize: 14, lineHeight: 20, flexShrink: 1 }, font('semibold')]}>{label}</Text>
      {onPress ? <Feather name="chevron-right" size={16} color={t.onTile} /> : null}
    </>
  );
  if (!onPress) return <View style={box}>{body}</View>;
  return (
    <Tappable accessibilityLabel={label} onPress={onPress} style={box}>
      {body}
    </Tappable>
  );
}

/** Angka utama layar (44 px, Poppins, angka tabular). */
export function Display({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return (
    <Text
      style={[
        { color: t.text, fontSize: 44, lineHeight: 48, letterSpacing: -1, fontVariant: ['tabular-nums'] },
        font('displayBold'),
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
export function Money({
  value,
  size = 15,
  color,
  style,
  fit,
}: {
  value: number;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
  /** Satu baris; di native ukuran mengecil bila tidak muat (kartu ringkasan). */
  fit?: boolean;
}) {
  const t = useTheme();
  const text = formatRupiah(value);
  const negative = text.startsWith('-');
  const digits = text.replace(/^-?Rp/, '');
  // Kartu ringkasan sempit: angka panjang (>= 10 karakter, mis. 12.450.000) dikecilkan, karena web tidak
  // mendukung adjustsFontSizeToFit.
  if (fit && digits.length >= 10) size = Math.round(size * 0.82);
  const big = size >= 28;
  return (
    <Text
      accessibilityLabel={text}
      numberOfLines={fit ? 1 : undefined}
      adjustsFontSizeToFit={fit}
      style={[
        { color: color ?? t.text, fontSize: size, lineHeight: Math.round(size * (big ? 1.1 : 1.45)), letterSpacing: big ? -1 : 0, fontVariant: ['tabular-nums'] },
        font(big ? 'displayBold' : 'semibold'),
        style,
      ]}
    >
      {negative ? '-' : ''}
      <Text style={[{ fontSize: Math.round(size * 0.55), letterSpacing: 0 }, font('medium')]}>Rp</Text>
      {digits}
    </Text>
  );
}

/** Judul layar (30 px, Poppins tebal). */
export function H1({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={[{ color: t.text, fontSize: 30, lineHeight: 36, letterSpacing: -0.5 }, font('displayBold'), style]}>
      {children}
    </Text>
  );
}

/** Judul bagian (22 px). */
export function Heading({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={[{ color: t.text, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 }, font('display'), style]}>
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
  small,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** ghost: bergaris tepi; text: tanpa garis tepi (aksi sekunder di samping tombol utama). */
  variant?: 'primary' | 'ghost' | 'text';
  /** Teks merah untuk aksi yang menghapus (mis. "Hapus budget"). */
  danger?: boolean;
  /** Lebih pendek (44 px), untuk aksi di samping isi baris. */
  small?: boolean;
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
          backgroundColor: primary ? t.primary : variant === 'ghost' ? t.card : 'transparent',
          borderWidth: variant === 'text' ? 0 : strokeWidth,
          borderColor: primary ? t.primary : t.outline,
          borderRadius: radius.md,
          minHeight: small ? 44 : 52,
          paddingHorizontal: small || variant === 'text' ? spacing.md : spacing.lg,
          alignItems: 'center',
          justifyContent: 'center',
        },
        variant === 'ghost' ? hardShadow(t, 3) : null,
        press(state),
        disabled ? { opacity: 0.45 } : null,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? t.primaryText : t.text} />
      ) : (
        <Text style={[{ color: primary ? t.primaryText : danger ? t.expense : t.text, fontSize: small ? 14 : 16, lineHeight: 22, textAlign: 'center' }, font('semibold')]}>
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
  const ring = useFocusRing();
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
          borderWidth: strokeWidth,
          borderColor: focused ? t.accent : t.lineStrong,
          borderRadius: radius.md,
          paddingHorizontal: spacing.lg,
          paddingVertical: 13,
          fontSize: 16,
          fontVariant: ['tabular-nums'],
        },
        ring(focused) as TextStyle | null,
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
          backgroundColor: selected ? t.yellow : t.card,
          borderWidth: strokeWidth,
          borderColor: t.lineStrong,
          minHeight: 38,
          justifyContent: 'center',
          paddingHorizontal: 14,
          borderRadius: radius.pill,
          marginRight: spacing.sm,
          marginBottom: spacing.sm,
        },
        press(state),
      ]}
    >
      <Text style={[{ color: selected ? t.onTile : t.text, fontSize: 14, lineHeight: 20 }, font(selected ? 'semibold' : 'medium')]}>{label}</Text>
    </Pressable>
  );
}

/** Pilihan besar berdampingan (satu terpilih: kuning bertepi tebal), mis. Pengeluaran/Pemasukan. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** Nama kelompok untuk pembaca layar. */
  label: string;
  options: ReadonlyArray<readonly [value: T, label: string]>;
  value: T;
  onChange: (value: T) => void;
}) {
  const t = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[surface(t, t.card, 3, radius.lg), { flexDirection: 'row', padding: spacing.xs, gap: spacing.xs }]}
    >
      {options.map(([key, text]) => {
        const selected = key === value;
        return (
          <Tappable
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(key)}
            style={{
              flex: 1,
              minHeight: 48,
              paddingHorizontal: spacing.sm,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.md,
              backgroundColor: selected ? t.yellow : 'transparent',
              borderWidth: strokeWidth,
              borderColor: selected ? t.onTile : 'transparent',
            }}
          >
            <Text style={[{ color: selected ? t.onTile : t.text, fontSize: 16, lineHeight: 22, textAlign: 'center' }, font(selected ? 'semibold' : 'medium')]}>
              {text}
            </Text>
          </Tappable>
        );
      })}
    </View>
  );
}

/** Isian jumlah uang besar (Poppins 700, 32 px) di kartu putih, dengan "Rp" kecil di depan. Kartu jadi cincin fokusnya. */
export function AmountInput({
  label,
  value,
  ...props
}: Pick<TextInputProps, 'onChangeText' | 'onSubmitEditing' | 'autoFocus'> & { label: string; value: number }) {
  const t = useTheme();
  const ring = useFocusRing();
  const [focused, setFocused] = useState(false);
  return (
    <Card style={[{ paddingVertical: spacing.md }, focused ? { borderColor: t.accent } : null, ring(focused)]}>
      <Label>{label}</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text style={[{ color: t.muted, fontSize: 18, lineHeight: 24 }, font('medium')]}>Rp</Text>
        <TextInput
          {...props}
          accessibilityLabel={`${label} dalam rupiah`}
          value={formatAmountInput(value)}
          placeholder="0"
          placeholderTextColor={t.muted}
          keyboardType="number-pad"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            { flex: 1, minWidth: 0, color: t.text, fontSize: 32, paddingVertical: spacing.xs, fontVariant: ['tabular-nums'] },
            font('displayBold'),
            Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null,
          ]}
        />
      </View>
    </Card>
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

/** Bagian: judul 22 px (dan aksi opsional) di atas, isinya di dalam kartu bertepi tebal. */
export function Section({
  title,
  action,
  children,
  color,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  /** Latar kartu isi (mis. t.mint untuk pesan "semua beres"). */
  color?: string;
}) {
  return (
    <View style={{ gap: spacing.md }}>
      {(title || action) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
          {title ? <Heading>{title}</Heading> : <View />}
          {action}
        </View>
      )}
      <Card color={color} style={{ gap: spacing.md }}>
        {children}
      </Card>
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
  height = 12,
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
      style={{
        height,
        borderRadius: radius.pill,
        backgroundColor: height >= 8 ? t.card : t.chip,
        borderWidth: height >= 8 ? strokeWidth : 0,
        borderColor: t.outline,
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={{
          height: '100%',
          width: fill.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
          borderRadius: radius.pill,
          backgroundColor: color ?? t.accent,
          alignItems: 'flex-end',
        }}
      >
        {coin ? <View style={{ width: height, height: '100%', borderRadius: height / 2, backgroundColor: t.coin }} /> : null}
      </Animated.View>
    </View>
  );
}
