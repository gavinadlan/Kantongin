import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { BrandMark } from '@/components/BrandMark';
import { Body, Button, H1, Input, Label, Screen } from '@/components/ui';
import { layout, spacing, useTheme } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthProvider';
import { safeNext } from '@/features/auth/redirect';
import { isSupabaseConfigured } from '@/lib/supabase';

export default function Login() {
  const t = useTheme();
  const { session, signIn, signUp } = useAuth();
  // Mis. dari tautan undangan: kembali ke sana setelah masuk.
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [mode, setMode] = useState<'masuk' | 'daftar'>('masuk');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (session) return <Redirect href={safeNext(next)} />;

  async function submit() {
    setBusy(true);
    setMessage(null);
    const err = mode === 'masuk' ? await signIn(email.trim(), password) : await signUp(email.trim(), password, name.trim());
    setBusy(false);
    if (err) setMessage(err);
  }

  return (
    <Screen maxWidth={layout.authMax}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.lg }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: spacing.lg, marginBottom: spacing.xl }}>
            {/* Ruang kosong logo (1/4 tingginya) sudah di BrandMark; geser agar tepi kiri logo sejajar teks. */}
            <View style={{ marginLeft: -spacing.sm }}>
              <BrandMark size={160} />
            </View>
            <View style={{ gap: spacing.sm }}>
              <H1>Catat uang, patungan, dan hemat bulan depan.</H1>
              <Body muted>{mode === 'masuk' ? 'Masuk untuk melanjutkan.' : 'Buat akun dengan email.'}</Body>
            </View>
          </View>

          {!isSupabaseConfigured && (
            <Body style={{ color: t.warn }}>
              Supabase belum dikonfigurasi. Salin .env.example menjadi .env, isi URL dan anon key, lalu jalankan ulang `npx expo start -c`.
            </Body>
          )}

          {mode === 'daftar' && (
            <View>
              <Label>Nama</Label>
              <Input value={name} onChangeText={setName} placeholder="Nama Anda" autoCapitalize="words" />
            </View>
          )}
          <View>
            <Label>Email</Label>
            <Input value={email} onChangeText={setEmail} placeholder="nama@email.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          </View>
          <View>
            <Label>Kata sandi</Label>
            <Input value={password} onChangeText={setPassword} placeholder="Minimal 6 karakter" secureTextEntry autoCapitalize="none" />
          </View>

          {message && <Body style={{ color: t.expense }}>{message}</Body>}

          <Button title={mode === 'masuk' ? 'Masuk' : 'Daftar'} onPress={submit} loading={busy} disabled={!email || password.length < 6} />
          <Button
            variant="ghost"
            title={mode === 'masuk' ? 'Belum punya akun? Daftar' : 'Sudah punya akun? Masuk'}
            onPress={() => {
              setMode(mode === 'masuk' ? 'daftar' : 'masuk');
              setMessage(null);
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
