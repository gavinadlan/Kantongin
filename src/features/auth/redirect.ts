/**
 * Tujuan setelah masuk (parameter `next` di /login). Hanya path di dalam aplikasi yang diterima,
 * agar tautan /login?next=https://situs-lain tidak bisa membawa pengguna keluar.
 */
export function safeNext(next: string | string[] | undefined): string {
  const value = Array.isArray(next) ? next[0] : next;
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  return value;
}
