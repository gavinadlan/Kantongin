import Feather from '@expo/vector-icons/Feather';
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Body, Button, Card, Columns, H1, Heading, InitialBadge, Input, Label, Pill, Placeholder, Screen, surface, Tappable } from '@/components/ui';
import { spacing, useBreakpoint, useTheme } from '@/constants/theme';
import { refreshGroup, useCreateGroup, useGroups, useJoinGroup, useMyGroupBalances, type GroupRecord } from '@/features/groups/api';
import { balancePill } from '@/features/groups/logic';

type Mode = 'create' | 'join' | null;

export default function Groups() {
  const t = useTheme();
  const bp = useBreakpoint();
  const router = useRouter();
  const groups = useGroups();
  const balances = useMyGroupBalances();
  const create = useCreateGroup();
  const join = useJoinGroup();

  // Saldo bisa berubah oleh anggota lain selama layar ini tidak terlihat (realtime hanya aktif di detail grup).
  const qc = useQueryClient();
  useFocusEffect(
    useCallback(() => {
      refreshGroup(qc);
    }, [qc]),
  );
  // Penanda tarik-untuk-muat-ulang sendiri: muat ulang otomatis saat fokus tidak memunculkan spinner.
  const [pulling, setPulling] = useState(false);

  const [mode, setMode] = useState<Mode>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  function open(next: Mode) {
    setMode(mode === next ? null : next);
    setText('');
    setError(null);
  }

  async function submit() {
    setError(null);
    try {
      const groupId = mode === 'create' ? await create.mutateAsync(text) : await join.mutateAsync(text);
      setMode(null);
      router.push(`/group/${groupId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal. Coba lagi.');
    }
  }

  const header = (
    <View style={{ gap: spacing.lg }}>
      <Card color={t.sky} style={{ padding: spacing.inset, gap: spacing.md }}>
        <H1 style={{ color: t.onTile, fontSize: 26, lineHeight: 32 }}>Bagi tagihan bareng teman</H1>
        <Body style={{ color: t.onTileMuted }}>Catat siapa membayar apa; aplikasi menghitung siapa berutang ke siapa.</Body>
        {/* Sebaris bila muat; bertumpuk bila sempit, agar label tidak terpotong. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.xs }}>
          <View style={{ flexGrow: 1, minWidth: 140 }}>
            <Button title="Buat grup" onPress={() => open('create')} />
          </View>
          <View style={{ flexGrow: 1, minWidth: 200 }}>
            <Button title="Gabung dengan kode" onPress={() => open('join')} variant="ghost" />
          </View>
        </View>
      </Card>
      {mode && (
        <Card style={{ gap: spacing.sm }}>
          <Label>{mode === 'create' ? 'Nama grup' : 'Kode undangan'}</Label>
          <Input
            value={text}
            onChangeText={setText}
            placeholder={mode === 'create' ? 'Mis. Liburan Bali' : 'Mis. a1b2c3d4e5f6'}
            autoCapitalize={mode === 'create' ? 'sentences' : 'none'}
            autoCorrect={false}
            autoFocus
            onSubmitEditing={submit}
          />
          {error && <Body style={{ color: t.expense }}>{error}</Body>}
          <Button
            title={mode === 'create' ? 'Buat' : 'Gabung'}
            onPress={submit}
            loading={create.isPending || join.isPending}
            disabled={!text.trim()}
          />
        </Card>
      )}
    </View>
  );

  const loadError = groups.error ?? balances.error;
  const reload = () => refreshGroup(qc);
  const pull = async () => {
    setPulling(true);
    await reload();
    setPulling(false);
  };
  const errorCard = loadError ? (
    <Card style={{ gap: spacing.md }}>
      <Body>{loadError.message}</Body>
      <Button variant="ghost" title="Muat ulang" onPress={reload} loading={groups.isFetching || balances.isFetching} />
    </Card>
  ) : null;

  const groupCard = (item: GroupRecord, index: number) => {
    // Belum dimuat: tanpa pil, agar tidak tampil "Lunas" yang belum tentu benar.
    const balance = balances.data?.[item.id];
    const pill = balance === undefined ? null : balancePill(balance);
    const count = `${item.memberCount} anggota`;
    return (
      <Tappable
        key={item.id}
        accessibilityLabel={`Buka grup ${item.name}, ${count}${pill ? `, ${pill.label}` : ''}`}
        onPress={() => router.push(`/group/${item.id}`)}
        style={[surface(t), { flexDirection: 'row', gap: spacing.md, padding: spacing.lg }]}
      >
        <InitialBadge name={item.name} index={index} />
        <View style={{ flex: 1, minWidth: 0, gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Body style={{ fontWeight: '600', fontSize: 16 }}>{item.name}</Body>
              <Body muted style={{ fontSize: 13 }}>
                {count}
              </Body>
            </View>
            <Feather name="chevron-right" size={20} color={t.muted} />
          </View>
          {pill && <Pill label={pill.label} dot={t[pill.dot]} color={pill.color && t[pill.color]} />}
        </View>
      </Tappable>
    );
  };

  const title = groups.data?.length ? <Heading>Grup Anda</Heading> : null;

  const empty = groups.isLoading ? (
    <Card>
      <Placeholder rows={2} />
    </Card>
  ) : groups.error ? null : (
    <Card style={{ gap: spacing.sm }}>
      <Heading>Belum ada patungan</Heading>
      <Body muted>Buat grup untuk makan malam berikutnya, atau gabung dengan kode dari teman.</Body>
    </Card>
  );

  // Layar lebar: pengantar dan tombol di kiri, daftar grup di kanan.
  if (bp === 'expanded') {
    return (
      <Screen wide>
        <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingTop: spacing.xxxl }} keyboardShouldPersistTaps="handled">
          <Columns
            left={header}
            right={
              <View style={{ gap: spacing.lg }}>
                {errorCard}
                {title}
                {groups.data?.length ? groups.data.map(groupCard) : empty}
              </View>
            }
          />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          data={groups.data ?? []}
          keyExtractor={(g) => g.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.lg, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          extraData={[balances.data, t]}
          refreshing={pulling}
          onRefresh={pull}
          ListHeaderComponent={
            <View style={{ gap: spacing.xl }}>
              {header}
              {errorCard}
              {title}
            </View>
          }
          ListEmptyComponent={empty ?? undefined}
          renderItem={({ item, index }) => groupCard(item, index)}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}
