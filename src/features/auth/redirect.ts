/**
 * Tujuan setelah masuk (parameter `next` di /login). Hanya path di dalam aplikasi yang diterima,
 * agar tautan /login?next=https://situs-lain tidak bisa membawa pengguna keluar.
 */
export function safeNext(next: string | string[] | undefined): string {
  const value = Array.isArray(next) ? next[0] : next;
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  return value;
}

export type AuthLink =
  | { kind: 'session'; accessToken: string; refreshToken: string }
  | { kind: 'error'; code: string };

/**
 * Isi tautan dari email Supabase (mis. reset kata sandi) yang membuka aplikasi:
 * `kantongin://reset-password#access_token=...&refresh_token=...&type=recovery`, atau
 * `...#error=access_denied&error_code=otp_expired&error_description=...` bila tautan sudah tidak berlaku.
 * null bila URL tidak membawa keduanya. Di web Supabase membaca URL sendiri (detectSessionInUrl).
 */
export function parseAuthLink(url: string | null | undefined): AuthLink | null {
  if (!url) return null;
  const params = new URLSearchParams();
  const hash = url.indexOf('#');
  const query = url.indexOf('?');
  if (query >= 0) new URLSearchParams(url.slice(query + 1, hash > query ? hash : undefined)).forEach((v, k) => params.set(k, v));
  if (hash >= 0) new URLSearchParams(url.slice(hash + 1)).forEach((v, k) => params.set(k, v));

  const error = params.get('error_code') || params.get('error');
  if (error) return { kind: 'error', code: error };
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) return { kind: 'session', accessToken, refreshToken };
  return null;
}
