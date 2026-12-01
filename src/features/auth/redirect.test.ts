import { describe, expect, it } from 'vitest';
import { parseAuthLink, safeNext } from './redirect';

describe('safeNext', () => {
  it('menerima path di dalam aplikasi, termasuk query', () => {
    expect(safeNext('/group/join/abc123')).toBe('/group/join/abc123');
    expect(safeNext('/group/new-expense?groupId=g1')).toBe('/group/new-expense?groupId=g1');
    expect(safeNext(['/group/x', '/lain'])).toBe('/group/x');
  });

  it('menolak URL luar dan nilai kosong', () => {
    expect(safeNext('https://contoh.com')).toBe('/');
    expect(safeNext('//contoh.com/x')).toBe('/');
    expect(safeNext('/\\contoh.com')).toBe('/');
    expect(safeNext('javascript:alert(1)')).toBe('/');
    expect(safeNext(undefined)).toBe('/');
    expect(safeNext('')).toBe('/');
  });
});

describe('parseAuthLink', () => {
  it('membaca token dari hash tautan reset', () => {
    expect(parseAuthLink('kantongin://reset-password#access_token=a.b.c&refresh_token=r1&type=recovery&expires_in=3600')).toEqual({
      kind: 'session',
      accessToken: 'a.b.c',
      refreshToken: 'r1',
    });
    // Expo Go memakai exp://<ip>:8081/--/path
    expect(parseAuthLink('exp://192.168.1.5:8081/--/reset-password#access_token=x&refresh_token=y')).toMatchObject({ kind: 'session' });
  });

  it('mengenali tautan kedaluwarsa, di hash atau query', () => {
    expect(
      parseAuthLink('kantongin://reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid'),
    ).toEqual({ kind: 'error', code: 'otp_expired' });
    expect(parseAuthLink('https://app.contoh/reset-password?error=access_denied')).toEqual({ kind: 'error', code: 'access_denied' });
  });

  it('null bila tidak ada token atau token tidak lengkap', () => {
    expect(parseAuthLink(null)).toBeNull();
    expect(parseAuthLink('kantongin://reset-password')).toBeNull();
    expect(parseAuthLink('kantongin://reset-password#access_token=x')).toBeNull();
    expect(parseAuthLink('kantongin://reset-password?next=%2F#type=recovery')).toBeNull();
  });
});
