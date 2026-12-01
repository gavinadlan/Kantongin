/**
 * Tautan mailto untuk tombol Kirim masukan. Isinya hanya versi aplikasi dan jenis perangkat:
 * tanpa nominal, nama, atau data keuangan lain.
 */
export function feedbackMailto(to: string, info: { version: string; platform: string }): string {
  const subject = 'Masukan Kantongin';
  const body = `Tulis masukan Anda di sini.\n\n---\nVersi aplikasi: ${info.version}\nPerangkat: ${info.platform}`;
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
