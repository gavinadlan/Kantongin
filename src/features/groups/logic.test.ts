import { describe, expect, it } from 'vitest';
import {
  balancePill,
  balanceText,
  buildSharedExpenseArgs,
  byItemInputFromForm,
  canCancelSettlement,
  canDeleteExpense,
  canMarkSettled,
  claimGuestMessage,
  claimTargets,
  computeSplit,
  debtPlan,
  groupErrorMessage,
  memberLabel,
  splitInputFromForm,
} from './logic';

const base = { groupId: 'g', paidBy: 'a', title: ' Makan ' };
const now = new Date('2026-10-14T05:00:00Z');
const sumSplits = (args: ReturnType<typeof buildSharedExpenseArgs>) =>
  args.p_splits.reduce((s, x) => s + x.share_amount, 0);

describe('buildSharedExpenseArgs', () => {
  it('rata: sisa rupiah ke pembayar, jumlah porsi = total', () => {
    const args = buildSharedExpenseArgs({ ...base, method: 'equal', total: 100000, memberIds: ['a', 'b', 'c'] }, now);
    expect(args.p_title).toBe('Makan');
    expect(args.p_client_id).toBeNull();
    expect(buildSharedExpenseArgs({ ...base, method: 'equal', total: 10, memberIds: ['a'], clientId: 'k1' }, now).p_client_id).toBe('k1');
    expect(args.p_total).toBe(100000);
    expect(args.p_occurred_at).toBe(now.toISOString());
    expect(args.p_items).toEqual([]);
    expect(args.p_splits).toEqual([
      { member_id: 'a', share_amount: 33334, percent: null },
      { member_id: 'b', share_amount: 33333, percent: null },
      { member_id: 'c', share_amount: 33333, percent: null },
    ]);
  });

  it('persen: menyimpan persen, porsi 0 dibuang', () => {
    const args = buildSharedExpenseArgs({ ...base, method: 'percent', total: 50000, percents: { a: 60, b: 40, c: 0 } });
    expect(args.p_splits).toEqual([
      { member_id: 'a', share_amount: 30000, percent: 60 },
      { member_id: 'b', share_amount: 20000, percent: 40 },
    ]);
  });

  it('nominal harus sama dengan total, pesan menyebut selisihnya', () => {
    expect(() => buildSharedExpenseArgs({ ...base, method: 'exact', total: 10000, amounts: { a: 5000, b: 4000 } })).toThrow(
      'Jumlah porsi Rp9.000, kurang Rp1.000 dari tagihan Rp10.000.',
    );
  });

  it('per item: total = subtotal + pajak + service - diskon, item dan bobot terkirim', () => {
    const args = buildSharedExpenseArgs({
      ...base,
      method: 'by_item',
      items: [
        { name: 'Nasi', price: 60000, assignees: [{ memberId: 'a' }, { memberId: 'b' }] },
        { name: 'Es', price: 40000, assignees: [{ memberId: 'c', weight: 2 }] },
      ],
      tax: 10000,
      discount: 5000,
    });
    expect(args.p_method).toBe('by_item');
    expect(args.p_total).toBe(105000);
    expect(args.p_tax).toBe(10000);
    expect(args.p_discount).toBe(5000);
    expect(args.p_items[1]).toEqual({ name: 'Es', price: 40000, assignees: [{ member_id: 'c', weight: 2 }] });
    expect(sumSplits(args)).toBe(105000);
  });

  it('menolak input kosong dengan pesan jelas', () => {
    expect(() => buildSharedExpenseArgs({ ...base, title: '  ', method: 'equal', total: 1000, memberIds: ['a'] })).toThrow(
      'Isi judul pengeluaran.',
    );
    expect(() => buildSharedExpenseArgs({ ...base, method: 'equal', total: 0, memberIds: ['a'] })).toThrow(
      'Jumlah harus lebih dari 0.',
    );
    expect(() => buildSharedExpenseArgs({ ...base, method: 'by_item', items: [] })).toThrow('Tambahkan minimal satu item.');
    expect(() =>
      buildSharedExpenseArgs({ ...base, method: 'by_item', items: [{ name: 'Teh', price: 5000, assignees: [] }] }),
    ).toThrow('Pilih siapa yang menanggung "Teh".');
  });
});

describe('groupErrorMessage', () => {
  it('memetakan kode rpc, menyembunyikan error database lain, meneruskan error form', () => {
    expect(groupErrorMessage({ message: 'invalid_code', code: 'P0001' })).toBe('Kode tidak ditemukan. Periksa lagi kodenya.');
    expect(groupErrorMessage({ message: 'new row violates row-level security policy', code: '42501' }, 'Gagal')).toBe('Gagal');
    expect(groupErrorMessage(new Error('Pilih minimal satu peserta.'))).toBe('Pilih minimal satu peserta.');
    expect(groupErrorMessage(null, 'Gagal')).toBe('Gagal');
  });

  it('error jaringan jadi pesan tanpa koneksi', () => {
    const offline = 'Tidak ada koneksi. Periksa internet Anda lalu coba lagi.';
    // Bentuk dari supabase-js saat fetch gagal: { message: 'TypeError: Failed to fetch', code: '' }.
    expect(groupErrorMessage({ message: 'TypeError: Failed to fetch', code: '' }, 'Gagal')).toBe(offline);
    expect(groupErrorMessage(new TypeError('Failed to fetch'))).toBe(offline);
    expect(groupErrorMessage(new TypeError('Network request failed'))).toBe(offline);
    expect(groupErrorMessage(new TypeError('Load failed'))).toBe(offline);
    expect(groupErrorMessage({ message: 'AbortError: The operation was aborted.' })).toBe(offline);
    expect(groupErrorMessage({ name: 'AbortError', message: 'signal is aborted without reason' })).toBe(offline);
    // Bukan error jaringan: tetap seperti sebelumnya.
    expect(groupErrorMessage(new Error('Isi judul pengeluaran.'))).toBe('Isi judul pengeluaran.');
  });

  it('kode baru dari 0006 (create_shared_expense, record_settlement)', () => {
    expect(groupErrorMessage({ message: 'already_settled', code: 'P0001' })).toBe('Pelunasan ini sudah dicatat. Saldo dimuat ulang.');
    expect(groupErrorMessage({ message: 'not_involved', code: 'P0001' })).toBe(
      'Hanya yang membayar atau yang menerima yang bisa menandai lunas.',
    );
    expect(groupErrorMessage({ message: 'invalid_amount', code: 'P0001' })).toBe('Jumlah harus angka bulat rupiah dan tidak boleh minus.');
    expect(groupErrorMessage({ message: 'not_allowed', code: 'P0001' })).toBe(
      'Hanya pembuat grup atau pemilik akun tujuan yang bisa menautkan tamu.',
    );
    expect(groupErrorMessage({ message: 'invalid_member', code: 'P0001' })).toBe(
      'Ada peserta yang bukan anggota grup ini. Muat ulang lalu coba lagi.',
    );
    expect(groupErrorMessage({ message: 'not_member', code: 'P0001' })).toBe('Anda bukan anggota grup ini.');
    expect(groupErrorMessage({ message: 'duplicate_member', code: 'P0001' })).toBe(
      'Ada peserta yang tercatat dua kali. Muat ulang lalu coba lagi.',
    );
  });
});

describe('balancePill', () => {
  it('memetakan saldo ke label dan token warna', () => {
    expect(balancePill(1250000)).toEqual({ label: 'Anda menerima Rp1.250.000', dot: 'income' });
    expect(balancePill(-60000)).toEqual({ label: 'Anda membayar Rp60.000', dot: 'expense', color: 'peach' });
    expect(balancePill(0)).toEqual({ label: 'Lunas', dot: 'aqua' });
  });
});

describe('memberLabel', () => {
  it('Anda untuk diri sendiri, tanda tamu, nama cadangan', () => {
    expect(memberLabel({ user_id: 'u1', guest_name: null, name: 'Ani' }, 'u1')).toBe('Anda');
    expect(memberLabel({ user_id: 'u2', guest_name: null, name: 'Budi' }, 'u1')).toBe('Budi');
    expect(memberLabel({ user_id: null, guest_name: 'Dodi', name: 'Dodi' }, 'u1')).toBe('Dodi (tamu)');
    expect(memberLabel({ user_id: 'u3', guest_name: null, name: null }, 'u1')).toBe('Anggota');
  });
});

describe('debtPlan', () => {
  it('saldo seimbang menghasilkan transfer', () => {
    expect(debtPlan({ a: 20000, b: -15000, c: -5000 })).toEqual([
      { from: 'b', to: 'a', amount: 15000 },
      { from: 'c', to: 'a', amount: 5000 },
    ]);
    expect(debtPlan({ a: 0, b: 0 })).toEqual([]);
  });

  it('saldo tidak seimbang menghasilkan null, bukan tebakan', () => {
    expect(debtPlan({ a: 20000, b: -15000 })).toBeNull();
  });
});

describe('byItemInputFromForm', () => {
  it('teks rupiah -> angka, anggota terpilih -> penanggung; hasilnya siap disimpan', () => {
    const input = byItemInputFromForm({
      items: [
        { name: 'Nasi goreng', priceText: '50.000', memberIds: ['a', 'b'] },
        { name: 'Es teh', priceText: '10000', memberIds: ['b'] },
      ],
      taxText: '6.000',
      serviceText: '',
      discountText: '1.000',
    });
    expect(input).toEqual({
      method: 'by_item',
      items: [
        { name: 'Nasi goreng', price: 50000, assignees: [{ memberId: 'a' }, { memberId: 'b' }] },
        { name: 'Es teh', price: 10000, assignees: [{ memberId: 'b' }] },
      ],
      tax: 6000,
      service: 0,
      discount: 1000,
    });

    // Subtotal a 25.000, b 35.000; pajak - diskon 5.000 dibagi proporsional: a 27.083,33 dan b 37.916,67 -> sisa 1 rupiah ke b.
    const args = buildSharedExpenseArgs({ ...input, groupId: 'g', paidBy: 'a', title: 'Makan' }, now);
    expect(args.p_method).toBe('by_item');
    expect(args.p_total).toBe(65000);
    expect(args.p_items[0].assignees).toEqual([
      { member_id: 'a', weight: 1 },
      { member_id: 'b', weight: 1 },
    ]);
    expect(args.p_splits).toEqual([
      { member_id: 'a', share_amount: 27083, percent: null },
      { member_id: 'b', share_amount: 37917, percent: null },
    ]);
    expect(sumSplits(args)).toBe(65000);
  });

  it('item tanpa harga atau tanpa penanggung ditolak dengan pesan jelas', () => {
    const form = { taxText: '', serviceText: '', discountText: '' };
    expect(() => computeSplit(byItemInputFromForm({ ...form, items: [{ name: 'Es', priceText: '', memberIds: ['a'] }] }))).toThrow(
      'Isi harga "Es".',
    );
    expect(() => computeSplit(byItemInputFromForm({ ...form, items: [{ name: 'Es', priceText: '5.000', memberIds: [] }] }))).toThrow(
      'Pilih siapa yang menanggung "Es".',
    );
  });
});

describe('canMarkSettled', () => {
  const guests = new Set(['g1', 'g2']);
  it('pihak terlibat boleh, orang lain tidak', () => {
    expect(canMarkSettled({ from: 'a', to: 'b', amount: 1 }, 'a', guests)).toBe(true);
    expect(canMarkSettled({ from: 'a', to: 'b', amount: 1 }, 'b', guests)).toBe(true);
    expect(canMarkSettled({ from: 'a', to: 'b', amount: 1 }, 'c', guests)).toBe(false);
    expect(canMarkSettled({ from: 'g1', to: 'b', amount: 1 }, 'c', guests)).toBe(false);
    expect(canMarkSettled({ from: 'a', to: 'b', amount: 1 }, undefined, guests)).toBe(false);
  });

  it('transfer antar-tamu boleh ditandai anggota mana pun', () => {
    expect(canMarkSettled({ from: 'g1', to: 'g2', amount: 1 }, 'c', guests)).toBe(true);
  });
});

describe('claimTargets', () => {
  const members = [
    { id: 'mO', user_id: 'uO' },
    { id: 'mB', user_id: 'uB' },
    { id: 'gF', user_id: null },
  ];
  it('pembuat grup boleh memilih akun mana pun, bukan tamu', () => {
    expect(claimTargets(members, 'uO', 'uO')).toEqual(['mO', 'mB']);
  });
  it('anggota biasa hanya akunnya sendiri; belum masuk tidak ada', () => {
    expect(claimTargets(members, 'uO', 'uB')).toEqual(['mB']);
    expect(claimTargets(members, 'uO', 'uX')).toEqual([]);
    expect(claimTargets(members, 'uO', undefined)).toEqual([]);
  });
});

describe('claimGuestMessage', () => {
  const names: Record<string, string> = { mA: 'Anda', gF: 'fauzan (tamu)', mF: 'fauzan', gZ: 'Zaki (tamu)' };
  const nameOf = (id: string) => names[id] ?? 'Anggota';
  it('menyebut utang tamu dalam rupiah, akun tujuan, dan tidak bisa dibatalkan', () => {
    expect(claimGuestMessage({ guestId: 'gF', targetName: 'fauzan', balances: { mA: 60000, gF: -60000, mF: 0 }, nameOf })).toBe(
      'fauzan (tamu) membayar Anda Rp60.000 akan pindah ke akun fauzan. Tindakan ini tidak bisa dibatalkan.',
    );
  });
  it('tamu tanpa utang', () => {
    expect(claimGuestMessage({ guestId: 'gZ', targetName: 'Anda', balances: { mA: 0, gZ: 0 }, nameOf })).toBe(
      'Semua catatan Zaki (tamu) akan pindah ke akun Anda. Tindakan ini tidak bisa dibatalkan.',
    );
  });
  it('saldo tidak seimbang: pakai saldo bersih', () => {
    expect(claimGuestMessage({ guestId: 'gF', targetName: 'fauzan', balances: { gF: -5000 }, nameOf })).toBe(
      'Saldo fauzan (tamu) (harus membayar Rp5.000) akan pindah ke akun fauzan. Tindakan ini tidak bisa dibatalkan.',
    );
  });
});

describe('canCancelSettlement', () => {
  const s = { from_member: 'mB', to_member: 'mO', created_by: 'uC' };
  it('pencatat, pihak yang terlibat, atau pembuat grup', () => {
    expect(canCancelSettlement(s, 'uO', 'uC', 'mC')).toBe(true); // pencatat
    expect(canCancelSettlement(s, 'uO', 'uB', 'mB')).toBe(true); // pengirim
    expect(canCancelSettlement(s, 'uX', 'uO', 'mO')).toBe(true); // penerima
    expect(canCancelSettlement({ ...s, to_member: 'g1' }, 'uO', 'uO', 'mO')).toBe(true); // pembuat grup
  });

  it('anggota lain ditolak, termasuk untuk pelunasan lama tanpa pencatat', () => {
    expect(canCancelSettlement(s, 'uO', 'uD', 'mD')).toBe(false);
    expect(canCancelSettlement({ ...s, created_by: null }, 'uO', 'uD', 'mD')).toBe(false);
    expect(canCancelSettlement(s, 'uO', undefined, 'mB')).toBe(false);
  });
});

describe('canDeleteExpense', () => {
  it('hanya pembuat pengeluaran atau pemilik grup', () => {
    expect(canDeleteExpense('u1', 'owner', 'u1')).toBe(true);
    expect(canDeleteExpense('u1', 'owner', 'owner')).toBe(true);
    expect(canDeleteExpense('u1', 'owner', 'u2')).toBe(false);
    expect(canDeleteExpense(null, 'owner', 'u2')).toBe(false);
    expect(canDeleteExpense(null, 'owner', undefined)).toBe(false);
  });
});

describe('balanceText', () => {
  it('positif menerima, negatif membayar, nol lunas', () => {
    expect(balanceText(25000)).toBe('akan menerima Rp25.000');
    expect(balanceText(-25000)).toBe('harus membayar Rp25.000');
    expect(balanceText(0)).toBe('lunas');
  });
});

describe('computeSplit (pratinjau form)', () => {
  it('menghitung porsi tanpa perlu judul', () => {
    expect(computeSplit({ method: 'percent', total: 100000, percents: { a: 50, b: 50 } }, 'a')).toEqual({
      total: 100000,
      shares: { a: 50000, b: 50000 },
    });
  });

  it('pesan persen dibulatkan dan memakai koma', () => {
    expect(() => computeSplit({ method: 'percent', total: 1000, percents: { a: 10.1, b: 20.2 } })).toThrow(
      'Total persen harus 100% (sekarang 30,3%).',
    );
  });

  it('tanpa peserta: pesan jelas untuk semua metode', () => {
    expect(() => computeSplit({ method: 'equal', total: 1000, memberIds: [] })).toThrow('Pilih minimal satu peserta.');
    expect(() => computeSplit({ method: 'percent', total: 1000, percents: {} })).toThrow('Pilih minimal satu peserta.');
    expect(() => computeSplit({ method: 'exact', total: 1000, amounts: {} })).toThrow('Pilih minimal satu peserta.');
  });
});

describe('splitInputFromForm', () => {
  const form = {
    total: 30000,
    memberIds: ['a', 'b'],
    percentText: { a: '33,5', b: '66.5', c: '100' },
    amountText: { a: '10.000', c: '5.000' },
  };

  it('rata: hanya peserta terpilih', () => {
    expect(splitInputFromForm({ ...form, method: 'equal' })).toEqual({ method: 'equal', total: 30000, memberIds: ['a', 'b'] });
  });

  it('persen: koma atau titik desimal, non-peserta diabaikan', () => {
    expect(splitInputFromForm({ ...form, method: 'percent' })).toEqual({
      method: 'percent',
      total: 30000,
      percents: { a: 33.5, b: 66.5 },
    });
  });

  it('nominal: format rupiah, kosong = 0', () => {
    expect(splitInputFromForm({ ...form, method: 'exact' })).toEqual({ method: 'exact', total: 30000, amounts: { a: 10000, b: 0 } });
  });

  it('persen bukan angka ditolak dengan pesan jelas', () => {
    expect(() => splitInputFromForm({ ...form, method: 'percent', percentText: { a: '1.2.3' } })).toThrow(
      'Persen harus berupa angka, mis. 33,5.',
    );
  });
});
