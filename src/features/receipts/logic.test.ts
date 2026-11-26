import { describe, expect, it } from 'vitest';
import { scanErrorMessage, targetWidth } from './logic';
import { reconcileReceipt } from './reconcile';

describe('scanErrorMessage', () => {
  it('berhasil atau sudah diproses = lanjut', () => {
    expect(scanErrorMessage(200)).toBeNull();
    expect(scanErrorMessage(409)).toBeNull();
  });
  it('memetakan balasan scan-receipt', () => {
    expect(scanErrorMessage(429)).toBe('Batas scan hari ini tercapai');
    expect(scanErrorMessage(503)).toBe('Layanan scan sedang penuh, coba lagi nanti atau isi manual');
    expect(scanErrorMessage(422)).toBe('Struk tidak terbaca, isi manual atau foto ulang');
    expect(scanErrorMessage(502)).toBe('Struk tidak terbaca, isi manual atau foto ulang');
  });
  it('jaringan, sesi, dan status lain tetap memberi jalan keluar', () => {
    expect(scanErrorMessage(null)).toMatch(/koneksi/);
    expect(scanErrorMessage(401)).toMatch(/Masuk lagi/);
    expect(scanErrorMessage(500)).toMatch(/isi manual/);
  });
});

it('targetWidth: kecilkan ke 1200, jangan perbesar', () => {
  expect(targetWidth(3024)).toBe(1200);
  expect(targetWidth(1200)).toBeNull();
  expect(targetWidth(900)).toBeNull();
});

it('reconcile di aplikasi: pembulatan sampai Rp100 bukan kesalahan', () => {
  const r = { items: [{ total_price: 50000 }], tax: 5500, serviceCharge: null, discount: null, rounding: null };
  expect(reconcileReceipt({ ...r, total: 55600 }).ok).toBe(true);
  expect(reconcileReceipt({ ...r, total: 55601 })).toEqual({ expectedTotal: 55500, diff: 101, ok: false });
});
