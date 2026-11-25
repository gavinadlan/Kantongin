import { describe, expect, it } from 'vitest';
import { dayLabel, firstName, formatDateLong, greetingFor } from './date';

describe('greetingFor', () => {
  const at = (h: number, m = 0) => new Date(2026, 10, 25, h, m);
  it('memilih sapaan sesuai jam', () => {
    expect(greetingFor(at(3, 59))).toBe('Selamat malam');
    expect(greetingFor(at(4))).toBe('Selamat pagi');
    expect(greetingFor(at(10, 59))).toBe('Selamat pagi');
    expect(greetingFor(at(11))).toBe('Selamat siang');
    expect(greetingFor(at(15))).toBe('Selamat sore');
    expect(greetingFor(at(17, 59))).toBe('Selamat sore');
    expect(greetingFor(at(18))).toBe('Selamat malam');
  });
});

describe('formatDateLong', () => {
  it('menulis hari, tanggal, bulan, tahun', () => {
    expect(formatDateLong(new Date(2026, 10, 25))).toBe('Rabu, 25 November 2026');
    expect(formatDateLong(new Date(2026, 0, 4))).toBe('Minggu, 4 Januari 2026');
  });
});

describe('dayLabel', () => {
  it('menyebut hari ini dan kemarin, juga melewati batas bulan dan tahun', () => {
    const now = new Date(2026, 0, 1, 0, 5);
    expect(dayLabel(new Date(2026, 0, 1, 23, 59), now)).toBe('Hari ini');
    expect(dayLabel(new Date(2025, 11, 31, 0, 0), now)).toBe('Kemarin');
    expect(dayLabel(new Date(2025, 11, 30), now)).toBe('Selasa, 30 Desember 2025');
    expect(dayLabel(new Date(2026, 10, 23), new Date(2026, 10, 25))).toBe('Senin, 23 November');
  });
});

describe('firstName', () => {
  it('mengambil kata pertama', () => {
    expect(firstName('  Gavin Adlan ')).toBe('Gavin');
    expect(firstName('')).toBe('');
    expect(firstName(undefined)).toBe('');
  });
});
