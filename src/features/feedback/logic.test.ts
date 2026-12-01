import { describe, expect, it } from 'vitest';
import { feedbackMailto } from './logic';

describe('feedbackMailto', () => {
  it('mengisi subjek dan info perangkat yang sudah di-encode', () => {
    const url = feedbackMailto('masukan@contoh.id', { version: '1.0.0', platform: 'ios 18.2' });
    expect(url.startsWith('mailto:masukan@contoh.id?subject=Masukan%20Kantongin&body=')).toBe(true);
    const body = decodeURIComponent(url.split('&body=')[1]);
    expect(body).toContain('Versi aplikasi: 1.0.0');
    expect(body).toContain('Perangkat: ios 18.2');
    expect(url).not.toMatch(/[ \n]/);
  });
});
