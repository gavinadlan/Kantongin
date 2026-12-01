import { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';

interface AuthState {
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string, name: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Kirim tautan atur kata sandi baru ke email; tautan membuka /reset-password. */
  requestPasswordReset: (email: string) => Promise<string | null>;
  updatePassword: (password: string) => Promise<string | null>;
  /** Hapus akun beserta semua datanya lewat Edge Function delete-account, lalu keluar. */
  deleteAccount: () => Promise<string | null>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => sub.subscription.unsubscribe();
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      session,
      loading,
      signIn: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return error ? error.message : null;
      },
      signUp: async (email, password, name) => {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } });
        if (error) return error.message;
        // Jika konfirmasi email aktif di Supabase, session belum ada sampai email dikonfirmasi.
        if (!data.session) return 'Cek email Anda untuk konfirmasi, lalu masuk.';
        return null;
      },
      signOut: async () => {
        await supabase.auth.signOut();
      },
      requestPasswordReset: async (email) => {
        // Web: https://<domain>/reset-password; HP: kantongin://reset-password (Expo Go: exp://<ip>:8081/--/reset-password).
        // Alamat ini harus terdaftar di Supabase > Authentication > URL Configuration > Redirect URLs.
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: Linking.createURL('/reset-password') });
        if (!error) return null;
        if (error.status === 429) return 'Terlalu sering meminta tautan. Coba lagi beberapa menit lagi.';
        return 'Tautan belum terkirim. Periksa alamat email dan koneksi, lalu coba lagi.';
      },
      updatePassword: async (password) => {
        const { error } = await supabase.auth.updateUser({ password });
        if (!error) return null;
        if (error.code === 'same_password') return 'Kata sandi baru harus berbeda dari yang lama.';
        if (error.code === 'weak_password') return 'Kata sandi terlalu lemah. Pakai minimal 6 karakter yang tidak mudah ditebak.';
        return 'Kata sandi belum tersimpan. Periksa koneksi, lalu coba lagi. Bila tetap gagal, minta tautan baru.';
      },
      deleteAccount: async () => {
        const { error } = await supabase.functions.invoke('delete-account', { body: { confirm: 'HAPUS' } });
        if (error) return 'Akun belum terhapus. Periksa koneksi, lalu coba lagi.';
        // Akun sudah tidak ada di server; cukup hapus sesi di perangkat ini.
        await supabase.auth.signOut({ scope: 'local' });
        return null;
      },
    }),
    [session, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam <AuthProvider>');
  return ctx;
}
