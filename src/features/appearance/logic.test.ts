import { describe, expect, it } from 'vitest';
import { parseThemeMode, resolveScheme } from './logic';

describe('resolveScheme', () => {
  it('pilihan pengguna menang atas mode perangkat', () => {
    expect(resolveScheme('light', 'dark')).toBe('light');
    expect(resolveScheme('dark', 'light')).toBe('dark');
  });
  it('system mengikuti perangkat, tanpa info = terang', () => {
    expect(resolveScheme('system', 'dark')).toBe('dark');
    expect(resolveScheme('system', 'light')).toBe('light');
    expect(resolveScheme('system', null)).toBe('light');
    expect(resolveScheme('system', undefined)).toBe('light');
  });
});

describe('parseThemeMode', () => {
  it('nilai tidak dikenal kembali ke system', () => {
    expect(parseThemeMode('dark')).toBe('dark');
    expect(parseThemeMode('gelap')).toBe('system');
    expect(parseThemeMode(undefined)).toBe('system');
  });
});
