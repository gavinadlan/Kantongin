import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { BrandMark } from '@/components/BrandMark';
import { Body, Button, Card, H1, InitialBadge, Input, Screen, Tappable } from '@/components/ui';
import { layout, spacing, useTheme } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthProvider';
import { useGroupBalances, useGroupMembers, useJoinGroup } from '@/features/groups/api';
import { ClaimGuestPanel } from '@/features/groups/GroupCards';
import { memberLabel } from '@/features/groups/logic';

/**
 * Tautan undangan: kantongin://group/join/<kode>. Langsung bergabung; bila gagal, sediakan input kode manual.
 * Setelah bergabung, bila grup punya tamu, tanya sekali apakah pengguna salah satunya (tamu ganda, A10).
 */
export default function JoinByLink() {
  const t = useTheme();
  const router = useRouter();
  const { session, loading } = useAuth();
  const { code } = useLocalSearchParams<{ code: string }>();
  const join = useJoinGroup();
  const [text, setText] = useState(code ?? '');
  const [error, setError] = useState<string | null>(null);
  const tried = useRef(false);
  // Grup yang baru diikuti; tamunya dimuat untuk pertanyaan "Apakah Anda salah satu dari ini?".
  const [joinedId, setJoinedId] = useState<string | null>(null);
  const [claiming, setClaiming] = useState<string | null>(null);
  const members = useGroupMembers(joinedId ?? undefined);
  const balances = useGroupBalances(joinedId ?? undefined);
  const myUserId = session?.user.id;
  const memberList = members.data ?? [];
  const guests = memberList.filter((m) => m.user_id === null);
  const myMemberId = memberList.find((m) => m.user_id === myUserId)?.id;
  const nameOf = (id: string) => {
    const m = memberList.find((x) => x.id === id);
    return m ? memberLabel(m, myUserId) : 'Anggota';
  };
  const openGroup = () => joinedId && router.replace(`/group/${joinedId}`);

  // Tanpa tamu (atau gagal memuat anggota): langsung ke grup.
  useEffect(() => {
    if (!joinedId) return;
    if (members.isError || (members.data && guests.length === 0)) router.replace(`/group/${joinedId}`);
  }, [joinedId, members.data, members.isError, guests.length, router]);

  async function submit(value: string) {
    setError(null);
    try {
      setJoinedId(await join.mutateAsync(value));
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
    <Screen maxWidth={layout.authMax}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.lg }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Ruang kosong logo sudah di BrandMark; tepi kiri logo disejajarkan dengan teks. */}
        <View style={{ marginLeft: -spacing.sm }}>
          <BrandMark size={160} />
        </View>
        <H1>Gabung grup</H1>
        {!joinedId && (
          <>
            <Card color={t.yellow} style={{ gap: spacing.sm }}>
              <Body style={{ color: t.onTileMuted }}>Kode undangan</Body>
              {error ? (
                <Input
                  accessibilityLabel="Kode undangan"
                  value={text}
                  onChangeText={setText}
                  autoCapitalize="none"
                  autoCorrect={false}
                  onSubmitEditing={() => submit(text)}
                />
              ) : (
                <Body selectable style={{ color: t.onTile, fontSize: 28, fontWeight: '700', letterSpacing: 1 }}>
                  {text}
                </Body>
              )}
            </Card>
            {error && <Body style={{ color: t.expense }}>{error}</Body>}
            <Button title="Gabung" onPress={() => submit(text)} loading={join.isPending} disabled={!text.trim()} />
          </>
        )}
        {joinedId && guests.length > 0 && myMemberId && (
          <Card style={{ gap: spacing.md }}>
            <Body>Apakah Anda salah satu dari ini? Utang dan porsinya akan pindah ke akun Anda.</Body>
            {guests.map((g, i) =>
              claiming === g.id ? (
                <ClaimGuestPanel
                  key={g.id}
                  groupId={joinedId}
                  guestId={g.id}
                  targets={[myMemberId]}
                  balances={balances.data ?? {}}
                  nameOf={nameOf}
                  onDone={openGroup}
                  onCancel={() => setClaiming(null)}
                />
              ) : (
                <Tappable
                  key={g.id}
                  accessibilityLabel={`Saya ${nameOf(g.id)}`}
                  onPress={() => setClaiming(g.id)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 }}
                >
                  <InitialBadge name={g.guest_name ?? nameOf(g.id)} index={i} size={40} round />
                  <Body style={{ flex: 1, fontWeight: '600' }}>{nameOf(g.id)}</Body>
                </Tappable>
              ),
            )}
            <Button variant="ghost" title="Bukan saya, lewati" onPress={openGroup} />
          </Card>
        )}
        {joinedId && members.isLoading && <Body muted>Memuat anggota grup...</Body>}
      </ScrollView>
    </Screen>
  );
}
