import { useLinkingURL } from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { FormScreen } from '@/components/FormScreen';
import { Body, Button, Input, Label } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthProvider';
import { parseAuthLink } from '@/features/auth/redirect';
import { supabase } from '@/lib/supabase';

/**
 * Dibuka dari tautan email "atur ulang kata sandi". Web: Supabase membaca token dari URL sendiri.
 * HP: token ada di hash deep link, dipasang dengan setSession.
 */
export default function ResetPassword() {
  const t = useTheme();
  const router = useRouter();
  const { session, loading, updatePassword } = useAuth();
  const url = useLinkingURL();
  const link = useMemo(() => parseAuthLink(url), [url]);
  const [linkError, setLinkError] = useState(false);
  const [applied, setApplied] = useState(false);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web' || link?.kind !== 'session') return;
    supabase.auth
      .setSession({ access_token: link.accessToken, refresh_token: link.refreshToken })
      .then(({ error }) => {
        setLinkError(!!error);
        setApplied(true);
      });
  }, [link]);

  const close = () => router.replace(session ? '/' : '/login');
  const waiting = loading || (Platform.OS !== 'web' && link?.kind === 'session' && !applied);
  const invalid = link?.kind === 'error' || linkError || (!waiting && !session);

  async function save() {
    setBusy(true);
    setMessage(null);
    const err = await updatePassword(password);
    setBusy(false);
    if (err) setMessage(err);
    else router.replace('/');
  }

  return (
    <FormScreen title="Kata sandi baru" onClose={close}>
      {waiting ? (
        <ActivityIndicator color={t.text} />
      ) : invalid ? (
        <View style={{ gap: 16 }}>
          <Body>Tautan ini sudah tidak berlaku atau sudah dipakai. Minta tautan baru dari layar Masuk, lalu buka tautan terbaru.</Body>
          <Button title="Ke layar Masuk" onPress={() => router.replace('/login')} />
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          <Body muted>Untuk {session?.user.email}</Body>
          <View>
            <Label>Kata sandi baru</Label>
            <Input value={password} onChangeText={setPassword} placeholder="Minimal 6 karakter" secureTextEntry autoCapitalize="none" autoComplete="new-password" />
          </View>
          <View>
            <Label>Ulangi kata sandi</Label>
            <Input value={repeat} onChangeText={setRepeat} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
          </View>
          {repeat.length >= password.length && repeat !== password && <Body style={{ color: t.expense }}>Kedua kata sandi belum sama.</Body>}
          {message && <Body style={{ color: t.expense }}>{message}</Body>}
          <Button title="Simpan kata sandi" onPress={save} loading={busy} disabled={password.length < 6 || repeat !== password} />
        </View>
      )}
    </FormScreen>
  );
}
