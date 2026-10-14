/**
 * Logika patungan (split bill). Murni (tanpa I/O) agar mudah diuji.
 * Semua jumlah adalah bilangan bulat rupiah. Jumlah semua porsi SELALU sama
 * persis dengan total yang dibagi.
 */
import { formatRupiah } from '@/lib/money';

export type Shares = Record<string, number>; // memberId -> rupiah

function assertInt(n: number, label: string) {
  if (!Number.isInteger(n) || n < 0) throw new Error(`${label} harus bilangan bulat >= 0`);
}

const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));

/**
 * Bagi `total` sebanding bobot BigInt dan bulatkan sekali: tiap orang dapat bagian bulat ke bawah,
 * lalu sisa rupiah diberikan satu-satu ke sisa bagi terbesar. Bila seri, `preferId` dulu, lalu urutan masukan.
 */
function largestRemainder(total: number, weights: Map<string, bigint>, preferId?: string): Shares {
  const sumW = [...weights.values()].reduce((a, b) => a + b, 0n);
  const t = BigInt(total);
  const shares: Shares = {};
  const order: Array<{ id: string; rem: bigint }> = [];
  let residual = total;
  for (const [id, w] of weights) {
    shares[id] = Number((t * w) / sumW);
    residual -= shares[id];
    order.push({ id, rem: (t * w) % sumW });
  }
  order.sort((a, b) => (a.rem !== b.rem ? (a.rem > b.rem ? -1 : 1) : Number(b.id === preferId) - Number(a.id === preferId)));
  for (let k = 0; residual > 0; k++, residual--) shares[order[k].id] += 1;
  return shares;
}

/**
 * Membagi `total` sesuai bobot (boleh pecahan, maks. 2 desimal), dibulatkan sekali:
 * sisa rupiah ke sisa bagi terbesar; bila seri, `payerId` dulu, lalu urutan masukan.
 * Contoh: Rp101 rata bertiga = 34/34/33 (pembayar termasuk yang 34).
 */
export function allocate(total: number, weights: Shares, payerId?: string): Shares {
  assertInt(total, 'total');
  const ids = Object.keys(weights);
  if (ids.length === 0) throw new Error('Tidak ada anggota untuk dibagi');
  const w100 = new Map(ids.map((id) => [id, BigInt(Math.round(weights[id] * 100))]));
  if ([...w100.values()].reduce((a, b) => a + b, 0n) <= 0n) throw new Error('Total bobot harus lebih dari 0');
  return largestRemainder(total, w100, payerId);
}

export function splitEqual(total: number, memberIds: string[], payerId?: string): Shares {
  const weights: Shares = {};
  memberIds.forEach((id) => (weights[id] = 1));
  return allocate(total, weights, payerId);
}

/** percents: memberId -> persen (total harus 100) */
export function splitPercent(total: number, percents: Shares, payerId?: string): Shares {
  const sum = Object.values(percents).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 100) > 0.001) {
    const shown = String(Math.round(sum * 100) / 100).replace('.', ',');
    throw new Error(`Total persen harus 100% (sekarang ${shown}%).`);
  }
  return allocate(total, percents, payerId);
}

/** amounts: memberId -> rupiah (total harus sama dengan tagihan) */
export function splitExact(total: number, amounts: Shares): Shares {
  const sum = Object.values(amounts).reduce((a, b) => a + b, 0);
  if (sum !== total) {
    const diff = `${sum < total ? 'kurang' : 'lebih'} ${formatRupiah(Math.abs(total - sum))}`;
    throw new Error(`Jumlah porsi ${formatRupiah(sum)}, ${diff} dari tagihan ${formatRupiah(total)}.`);
  }
  Object.values(amounts).forEach((v) => assertInt(v, 'nominal'));
  return { ...amounts };
}

export interface BillItem {
  price: number; // harga total item (sudah x qty)
  /** siapa yang ikut menanggung item ini, dengan bobot (default 1) */
  assignees: Array<{ memberId: string; weight?: number }>;
}

export interface ByItemInput {
  items: BillItem[];
  tax?: number;
  serviceCharge?: number;
  discount?: number;
  payerId?: string;
}

export interface ByItemResult {
  shares: Shares;
  subtotal: number;
  grandTotal: number; // subtotal + pajak + service - diskon
}

/**
 * Bagi per item. Pajak, service, dan diskon dibagi proporsional terhadap subtotal item
 * masing-masing orang. Porsi tiap orang dihitung sebagai pecahan persis lalu dibulatkan sekali
 * (sisa terbesar; bila seri, pembayar dulu), bukan per item, agar selisih pembulatan tidak menumpuk.
 */
export function splitByItems(input: ByItemInput): ByItemResult {
  const { items, payerId } = input;
  const tax = input.tax ?? 0;
  const service = input.serviceCharge ?? 0;
  const discount = input.discount ?? 0;
  assertInt(tax, 'pajak');
  assertInt(service, 'service');
  assertInt(discount, 'diskon');

  const rows = items.map((item) => {
    assertInt(item.price, 'harga item');
    if (item.assignees.length === 0) throw new Error('Setiap item harus punya minimal satu orang');
    const weights = new Map<string, bigint>();
    for (const a of item.assignees) {
      weights.set(a.memberId, (weights.get(a.memberId) ?? 0n) + BigInt(Math.round((a.weight ?? 1) * 100)));
    }
    const sumW = [...weights.values()].reduce((x, y) => x + y, 0n);
    if (sumW <= 0n) throw new Error('Total bobot harus lebih dari 0');
    return { price: BigInt(item.price), weights, sumW };
  });

  const subtotal = items.reduce((sum, item) => sum + item.price, 0);
  const grandTotal = subtotal + tax + service - discount;
  if (grandTotal < 0) throw new Error('Diskon lebih besar dari total tagihan');
  if (subtotal === 0) throw new Error('Total harga item harus lebih dari 0');

  // Bagian subtotal tiap orang = Σ harga × bobot / total bobot item, disimpan sebagai pembilang
  // atas penyebut bersama (KPK total bobot) agar persis. Porsi = grandTotal × bagian / subtotal.
  const lcm = rows.reduce((acc, r) => (acc * r.sumW) / gcd(acc, r.sumW), 1n);
  const parts = new Map<string, bigint>();
  for (const r of rows) {
    for (const [id, w] of r.weights) parts.set(id, (parts.get(id) ?? 0n) + r.price * w * (lcm / r.sumW));
  }
  return { shares: largestRemainder(grandTotal, parts, payerId), subtotal, grandTotal };
}

export interface Transfer {
  from: string; // yang berutang
  to: string; // yang menerima
  amount: number;
}

/**
 * Penyederhanaan utang. `balances`: memberId -> saldo bersih
 * (positif = harus menerima, negatif = harus membayar). Jumlah saldo harus 0.
 * Greedy: pasangkan penghutang terbesar dengan penerima terbesar.
 */
export function simplifyDebts(balances: Shares): Transfer[] {
  const sum = Object.values(balances).reduce((a, b) => a + b, 0);
  if (sum !== 0) throw new Error(`Jumlah saldo harus 0 (sekarang ${sum})`);

  const debtors = Object.entries(balances)
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, amt: -v }))
    .sort((a, b) => b.amt - a.amt);
  const creditors = Object.entries(balances)
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, amt: v }))
    .sort((a, b) => b.amt - a.amt);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amt, creditors[j].amt);
    if (pay > 0) transfers.push({ from: debtors[i].id, to: creditors[j].id, amount: pay });
    debtors[i].amt -= pay;
    creditors[j].amt -= pay;
    if (debtors[i].amt === 0) i++;
    if (creditors[j].amt === 0) j++;
  }
  return transfers;
}

/**
 * Saldo bersih dari daftar pengeluaran bersama dan pelunasan.
 * net = dibayar - porsi + pelunasan dikirim - pelunasan diterima
 */
export function computeBalances(
  expenses: Array<{ paidBy: string; total: number; shares: Shares }>,
  settlements: Array<{ from: string; to: string; amount: number }> = [],
): Shares {
  const net: Shares = {};
  const add = (id: string, v: number) => (net[id] = (net[id] ?? 0) + v);
  for (const e of expenses) {
    add(e.paidBy, e.total);
    for (const [id, v] of Object.entries(e.shares)) add(id, -v);
  }
  for (const s of settlements) {
    add(s.from, s.amount);
    add(s.to, -s.amount);
  }
  return net;
}
