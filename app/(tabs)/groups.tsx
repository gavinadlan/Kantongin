import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Body, Button, Card, Columns, EmptyState, H1, Input, Label, Screen, Tappable } from '@/components/ui';
import { spacing, useBreakpoint, useTheme } from '@/constants/theme';
import { useCreateGroup, useGroups, useJoinGroup } from '@/features/groups/api';

type Mode = 'create' | 'join' | null;

export default function Groups() {
  const t = useTheme();
  const bp = useBreakpoint();
  const router = useRouter();
  const groups = useGroups();
  const create = useCreateGroup();
  const join = useJoinGroup();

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
    <View style={{ gap: spacing.md, marginBottom: spacing.lg }}>
      <H1>Bagi tagihan bersama teman.</H1>
      <Body muted>Catat siapa membayar apa; aplikasi menghitung siapa berutang ke siapa.</Body>
      {/* Sebaris bila muat; bertumpuk bila sempit, agar label tidak terpotong. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm }}>
        <View style={{ flexGrow: 1, minWidth: 140 }}>
          <Button title="Buat grup" onPress={() => open('create')} />
        </View>
        <View style={{ flexGrow: 1, minWidth: 200 }}>
          <Button title="Gabung dengan kode" onPress={() => open('join')} variant="ghost" />
        </View>
      </View>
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
      {groups.error && <Body style={{ color: t.expense }}>{groups.error.message}</Body>}
    </View>
  );

  const groupRow = (item: { id: string; name: string }) => (
    <Tappable
      key={item.id}
      accessibilityLabel={`Buka grup ${item.name}`}
      onPress={() => router.push(`/group/${item.id}`)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.lg,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderColor: t.border,
      }}
    >
      <Body style={{ flex: 1, fontWeight: '600', fontSize: 16 }}>{item.name}</Body>
      <Feather name="chevron-right" size={18} color={t.muted} />
    </Tappable>
  );

  const empty = groups.isLoading ? (
    <Body muted>Memuat...</Body>
  ) : (
    <EmptyState title="Belum ada patungan." hint="Buat grup untuk makan malam berikutnya, atau gabung dengan kode dari teman." />
  );

  // Layar lebar: pengantar dan tombol di kiri, daftar grup di kanan.
  if (bp === 'expanded') {
    return (
      <Screen wide>
        <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingTop: spacing.xxl }} keyboardShouldPersistTaps="handled">
          <Columns left={header} right={<View>{groups.data?.length ? groups.data.map(groupRow) : empty}</View>} />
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
          contentContainerStyle={{ padding: spacing.lg, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          refreshing={groups.isRefetching}
          onRefresh={() => groups.refetch()}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          renderItem={({ item }) => groupRow(item)}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}
