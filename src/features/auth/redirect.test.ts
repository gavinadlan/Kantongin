import { describe, expect, it } from 'vitest';
import { safeNext } from './redirect';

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
