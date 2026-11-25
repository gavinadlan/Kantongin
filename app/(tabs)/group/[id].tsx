import { Tabs, useLocalSearchParams, useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Body, Button, Columns, H1, Screen } from '@/components/ui';
import { spacing, useBreakpoint, useTheme } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthProvider';
import { RequireAuth } from '@/features/auth/RequireAuth';
import {
  useGroupBalances,
  useGroupMembers,
  useGroupRealtime,
  useGroups,
  useSettlements,
  useSharedExpenses,
} from '@/features/groups/api';
import { BalanceCard, BalanceHero, ExpensesCard, InviteCard, MembersCard } from '@/features/groups/GroupCards';
import { memberLabel } from '@/features/groups/logic';

export default function GroupDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <RequireAuth next={`/group/${id}`}>
      <GroupDetail />
    </RequireAuth>
  );
}

function GroupDetail() {
  const t = useTheme();
  const bp = useBreakpoint();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const groups = useGroups();
  const members = useGroupMembers(id);
  const expenses = useSharedExpenses(id);
  const balances = useGroupBalances(id);
  const settlements = useSettlements(id);
  useGroupRealtime(id);

  const group = groups.data?.find((g) => g.id === id);
  const myUserId = session?.user.id;
  const memberList = members.data ?? [];
  const labels = new Map(memberList.map((m) => [m.id, memberLabel(m, myUserId)]));
  const nameOf = (memberId: string) => labels.get(memberId) ?? 'Anggota';
  const myMemberId = memberList.find((m) => m.user_id === myUserId)?.id;
  const guestIds = new Set(memberList.filter((m) => m.user_id === null).map((m) => m.id));

  const loading = groups.isLoading || members.isLoading || expenses.isLoading || balances.isLoading || settlements.isLoading;
  const error = groups.error ?? members.error ?? expenses.error ?? balances.error ?? settlements.error;
  const reload = () => {
    groups.refetch();
    members.refetch();
    expenses.refetch();
    balances.refetch();
    settlements.refetch();
  };

  const errorBox = error && (
    <>
      <Body style={{ color: t.expense }}>{error.message}</Body>
      <Button variant="ghost" title="Muat ulang" onPress={reload} />
    </>
  );

  if (!group) {
    return (
      <Screen style={{ padding: spacing.lg, gap: spacing.md }}>
        {errorBox || <Body muted>{loading ? 'Memuat...' : 'Grup tidak ditemukan atau Anda bukan anggotanya.'}</Body>}
      </Screen>
    );
  }

  const addExpense = (
    <Button title="Tambah pengeluaran" onPress={() => router.push({ pathname: '/group/new-expense', params: { groupId: group.id } })} />
  );

  return (
    <Screen wide>
      <Tabs.Screen options={{ title: group.name, headerTitleContainerStyle: { flexShrink: 1, minWidth: 0 } }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: bp === 'compact' ? spacing.lg : spacing.xl,
            paddingTop: bp === 'expanded' ? spacing.xxl : spacing.lg,
            paddingBottom: spacing.xxxl,
            gap: spacing.xl,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Di layar lebar header disembunyikan (navigasi di sidebar), jadi nama grup tampil di isi. */}
          {bp === 'expanded' && <H1>{group.name}</H1>}
          {errorBox}
          {loading && <Body muted>Memuat...</Body>}
          <Columns
            left={members.data && balances.data ? <BalanceHero balances={balances.data} myMemberId={myMemberId} action={addExpense} /> : addExpense}
            right={
              <>
                {members.data && balances.data && (
                  <BalanceCard
                    group={group}
                    balances={balances.data}
                    settlements={settlements.data ?? []}
                    nameOf={nameOf}
                    myMemberId={myMemberId}
                    myUserId={myUserId}
                    guestIds={guestIds}
                    onReload={reload}
                  />
                )}
                {members.data && expenses.data && (
                  <ExpensesCard group={group} expenses={expenses.data} nameOf={nameOf} myMemberId={myMemberId} myUserId={myUserId} />
                )}
                {members.data && (
                  <MembersCard group={group} members={members.data} balances={balances.data ?? {}} nameOf={nameOf} myUserId={myUserId} />
                )}
                <InviteCard group={group} />
              </>
            }
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
