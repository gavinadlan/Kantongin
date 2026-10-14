import { Redirect } from 'expo-router';
import { ReactNode } from 'react';
import { Screen } from '@/components/ui';
import { useAuth } from './AuthProvider';

/** Tampilkan isi hanya bila sudah masuk; bila belum, ke login lalu kembali ke `next` setelah masuk. */
export function RequireAuth({ next, children }: { next: string; children: ReactNode }) {
  const { session, loading } = useAuth();
  if (loading) return <Screen>{null}</Screen>;
  if (!session) return <Redirect href={{ pathname: '/login', params: { next } }} />;
  return <>{children}</>;
}
