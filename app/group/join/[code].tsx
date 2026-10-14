import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Body, Button, Card, Input, Label, Screen } from '@/components/ui';
import { spacing, useTheme } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthProvider';
import { useJoinGroup } from '@/features/groups/api';

/** Tautan undangan: kantongin://group/join/<kode>. Langsung bergabung; bila gagal, sediakan input kode manual. */
export default function JoinByLink() {
  const t = useTheme();
  const router = useRouter();
  const { session, loading } = useAuth();
  const { code } = useLocalSearchParams<{ code: string }>();
  const join = useJoinGroup();
  const [text, setText] = useState(code ?? '');
  const [error, setError] = useState<string | null>(null);
  const tried = useRef(false);

  async function submit(value: string) {
    setError(null);
    try {
      const groupId = await join.mutateAsync(value);
      router.replace(`/group/${groupId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal bergabung. Coba lagi.');
    }
  }

  useEffect(() => {
    if (!session || !code || tried.current) return;
    tried.current = true;
    submit(code); // sekali per tautan
  }, [session, code]);

  if (loading) return <Screen>{null}</Screen>;
  if (!session) return <Redirect href={{ pathname: '/login', params: { next: `/group/join/${encodeURIComponent(code ?? '')}` } }} />;

  return (
    <Screen style={{ padding: spacing.lg }}>
      <Card style={{ gap: spacing.sm }}>
        {join.isPending && <Body muted>Bergabung ke grup...</Body>}
        {error && (
          <View style={{ gap: spacing.sm }}>
            <Body style={{ color: t.expense }}>{error}</Body>
            <Label>Kode undangan</Label>
            <Input value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} onSubmitEditing={() => submit(text)} />
            <Button title="Gabung" onPress={() => submit(text)} loading={join.isPending} disabled={!text.trim()} />
          </View>
        )}
      </Card>
    </Screen>
  );
}
