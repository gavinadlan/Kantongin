import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { FormScreen } from '@/components/FormScreen';
import { Body, Button, Card, Heading, Input, Label } from '@/components/ui';
import { spacing, useTheme } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthProvider';

const WORD = 'HAPUS';

export default function DeleteAccount() {
  const t = useTheme();
  const router = useRouter();
  const { session, deleteAccount } = useAuth();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setMessage(null);
    const err = await deleteAccount();
    setBusy(false);
    if (err) setMessage(err);
    else router.replace('/login');
  }

  return (
    <FormScreen title="Hapus akun" onClose={() => router.back()}>
      <Body>
        Akun {session?.user.email} akan dihapus permanen. Tindakan ini tidak bisa dibatalkan, dan data yang terhapus tidak bisa
        dipulihkan.
      </Body>
      <Card style={{ gap: spacing.sm }}>
        <Heading>Yang dihapus</Heading>
        <Body>Profil dan login, dompet, transaksi, kategori buatan sendiri, budget, struk beserta fotonya.</Body>
      </Card>
      <Card style={{ gap: spacing.sm }}>
        <Heading>Patungan</Heading>
        <Body>
          Catatan patungan juga milik teman Anda, jadi tidak dihapus agar saldo mereka tetap benar. Di grup yang masih dipakai, nama Anda
          tetap tampil sebagai tamu. Grup buatan Anda diserahkan ke anggota yang paling lama bergabung. Grup yang hanya berisi Anda dan
          tamu ikut terhapus.
        </Body>
        <Body muted>Sebaiknya selesaikan utang-piutang patungan lebih dulu.</Body>
      </Card>
      <View>
        <Label>Ketik {WORD} untuk melanjutkan</Label>
        <Input value={typed} onChangeText={setTyped} placeholder={WORD} autoCapitalize="characters" autoCorrect={false} />
      </View>
      {message && <Body style={{ color: t.expense }}>{message}</Body>}
      <Button variant="ghost" danger title="Hapus akun permanen" onPress={confirm} loading={busy} disabled={typed.trim().toUpperCase() !== WORD} />
      <Button variant="text" title="Batal" onPress={() => router.back()} />
    </FormScreen>
  );
}
