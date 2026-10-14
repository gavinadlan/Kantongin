import { View } from 'react-native';
import { Body, Button, Card, Label, Screen } from '@/components/ui';
import { spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthProvider';

export default function Settings() {
  const { session, signOut } = useAuth();
  return (
    <Screen style={{ padding: spacing.lg, gap: spacing.lg }}>
      <Card>
        <Label>Akun</Label>
        <Body>{session?.user.email}</Body>
      </Card>
      <View>
        <Button variant="ghost" title="Keluar" onPress={signOut} />
      </View>
    </Screen>
  );
}
