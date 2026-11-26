import { describe, expect, it } from 'vitest';
import { formatAmountInput, formatRupiah, fromDb, parseRupiah, parseSignedRupiah } from './money';
import { periodFor } from './date';

describe('money', () => {
  it('formatRupiah', () => {
    expect(formatRupiah(0)).toBe('Rp0');
    expect(formatRupiah(1500000)).toBe('Rp1.500.000');
    expect(formatRupiah(-2500)).toBe('-Rp2.500');
  });

  it('parseRupiah', () => {
    expect(parseRupiah('15.000')).toBe(15000);
    expect(parseRupiah('Rp 1.500.000')).toBe(1500000);
    expect(parseRupiah('')).toBe(0);
  });

  it('formatAmountInput', () => {
    expect(formatAmountInput(15000)).toBe('15.000');
    expect(formatAmountInput(0)).toBe('');
  });

  it('fromDb menerima string NUMERIC', () => {
    expect(fromDb('15000.00')).toBe(15000);
    expect(fromDb(null)).toBe(0);
  });
});

it('parseSignedRupiah', () => {
  expect(parseSignedRupiah('-50')).toBe(-50);
  expect(parseSignedRupiah(' -1.000')).toBe(-1000);
  expect(parseSignedRupiah('75')).toBe(75);
  expect(parseSignedRupiah('-')).toBe(0);
});

describe('periodFor', () => {
  it('default tanggal 1', () => {
    const p = periodFor(new Date(2026, 9, 6));
    expect(p.monthKey).toBe('2026-10-01');
    expect(p.start.getDate()).toBe(1);
    expect(p.end.getMonth()).toBe(10);
  });

  it('tanggal gajian 25: 6 Okt masuk periode yang mulai 25 Sep', () => {
    const p = periodFor(new Date(2026, 9, 6), 25);
    expect(p.monthKey).toBe('2026-09-01');
    expect(p.start.getMonth()).toBe(8);
    expect(p.start.getDate()).toBe(25);
    expect(p.end.getMonth()).toBe(9);
  });

  it('awal Januari dengan gajian 25 mundur ke Desember tahun lalu', () => {
    const p = periodFor(new Date(2026, 0, 10), 25);
    expect(p.start.getFullYear()).toBe(2025);
    expect(p.start.getMonth()).toBe(11);
  });
});
