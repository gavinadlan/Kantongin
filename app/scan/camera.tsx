import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { FormScreen } from '@/components/FormScreen';
import { Body, Button, Card, surface } from '@/components/ui';
import { radius, spacing, useTheme } from '@/constants/theme';
import { useScanReceipt } from '@/features/receipts/api';

const web = Platform.OS === 'web';

export default function ScanCamera() {
  const router = useRouter();
  const t = useTheme();
  const scan = useScanReceipt();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState<string | null>(null);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  async function send(photo: { uri: string; width: number }) {
    setError(null);
    try {
      const id = await scan.mutateAsync(photo);
      router.replace({ pathname: '/scan/review', params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan gagal. Coba lagi atau isi manual.');
    }
  }

  async function takePhoto() {
    const photo = await camera.current?.takePictureAsync({ quality: 0.8 }).catch(() => null);
    if (!photo) return setError('Foto gagal diambil. Coba lagi.');
    send(photo);
  }

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (!result.canceled && result.assets[0]) send(result.assets[0]);
  }

  const busy = scan.isPending;
  const granted = permission?.granted;

  return (
    <FormScreen title="Scan struk" onClose={close}>
      <Body muted>Foto struk dikirim ke layanan AI Google (Gemini) untuk dibaca.</Body>

      {!web && granted && (
        <View style={[surface(t, t.card, 4, radius.lg), { overflow: 'hidden', aspectRatio: 3 / 4 }]}>
          <CameraView ref={camera} style={{ flex: 1 }} facing="back" />
        </View>
      )}

      {!web && permission && !granted && (
        <Card color={t.yellow} style={{ gap: spacing.md }}>
          <Body style={{ color: t.onTile }}>
            Kantongin perlu izin kamera untuk memotret struk. Anda juga bisa memilih foto struk dari galeri.
          </Body>
          {permission.canAskAgain ? (
            <Button variant="ghost" title="Izinkan kamera" onPress={requestPermission} />
          ) : (
            <Button variant="ghost" title="Buka Pengaturan" onPress={() => Linking.openSettings()} />
          )}
        </Card>
      )}

      {busy && <Body>Membaca struk, biasanya sekitar 10 detik…</Body>}
      {error && <Body style={{ color: t.expense }}>{error}</Body>}

      {!web && granted && <Button title="Ambil foto" onPress={takePhoto} loading={busy} />}
      <Button variant={web || !granted ? 'primary' : 'ghost'} title="Pilih dari galeri" onPress={pickPhoto} disabled={busy} loading={busy && (web || !granted)} />
      <Button variant="text" title="Isi manual" onPress={() => router.replace('/transaction/new')} disabled={busy} />
    </FormScreen>
  );
}
