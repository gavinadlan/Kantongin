/**
 * Satu-satunya implementasi pencocokan total struk, dipakai Edge Function (Deno) dan aplikasi
 * (`src/features/receipts/reconcile.ts`). Sengaja tanpa impor apa pun agar aman di kedua runtime.
 * Uang = bilangan bulat rupiah.
 */
export interface ReconcileInput {
  items: { total_price: number }[];
  tax: number | null;
  serviceCharge: number | null;
  discount: number | null;
  rounding: number | null;
  total: number;
}

/** Cocokkan total dengan item + pajak + service - diskon + pembulatan. */
export function reconcileReceipt(r: ReconcileInput, tolerance = 100) {
  const items = r.items.reduce((sum, i) => sum + i.total_price, 0);
  const expectedTotal = items + (r.tax ?? 0) + (r.serviceCharge ?? 0) - (r.discount ?? 0) + (r.rounding ?? 0);
  const diff = r.total - expectedTotal;
  return { expectedTotal, diff, ok: Math.abs(diff) <= tolerance };
}
