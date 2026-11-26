import { expect, it, vi } from 'vitest';
import { AiError } from './ai';
import { handleScan, type ScanDeps } from './scan';

const raw = { items: [{ name: 'Nasi', total_price: 15000 }], total: 15000, date: '2026-11-25' };

function deps(over: Partial<ScanDeps> = {}) {
  return {
    limit: 10,
    getStatus: vi.fn(async () => 'processing' as string | null),
    consume: vi.fn(async () => 1 as number | null),
    refund: vi.fn(async () => {}),
    extract: vi.fn(async (): Promise<unknown> => raw),
    claim: vi.fn(async () => true),
    saveItems: vi.fn(async () => {}),
    markFailed: vi.fn(async () => {}),
    logError: vi.fn(),
    ...over,
  };
}
const fail = (e: Error) => ({ extract: vi.fn(async () => { throw e; }) });

it('berhasil: kuota terpakai, item tersimpan', async () => {
  const d = deps();
  expect(await handleScan(d)).toEqual({ status: 200, body: { status: 'needs_review', warnings: [] } });
  expect(d.saveItems).toHaveBeenCalledOnce();
  expect(d.refund).not.toHaveBeenCalled();
});

it('tidak ada atau sudah diproses: kuota tidak disentuh', async () => {
  const none = deps({ getStatus: async () => null });
  expect((await handleScan(none)).status).toBe(404);
  const done = deps({ getStatus: async () => 'confirmed' });
  expect((await handleScan(done)).status).toBe(409);
  expect(none.consume).not.toHaveBeenCalled();
  expect(done.consume).not.toHaveBeenCalled();
});

it('batas harian: 429 tanpa memanggil model atau refund', async () => {
  const d = deps({ consume: async () => null });
  expect(await handleScan(d)).toEqual({ status: 429, body: { error: 'daily_limit', limit: 10 } });
  expect(d.extract).not.toHaveBeenCalled();
  expect(d.refund).not.toHaveBeenCalled();
});

it.each(['gemini 429', 'gemini 503'])('%s: refund, 503 ai_busy, struk tetap bisa dicoba lagi', async (message) => {
  const d = deps(fail(new AiError('busy', message)));
  expect(await handleScan(d)).toEqual({ status: 503, body: { error: 'ai_busy' } });
  expect(d.refund).toHaveBeenCalledOnce();
  expect(d.markFailed).not.toHaveBeenCalled();
});

it('tidak terbaca atau bukan struk: refund, failed, 422', async () => {
  for (const over of [fail(new AiError('unreadable', 'x')), { extract: async () => ({ items: [], total: 0 }) }]) {
    const d = deps(over);
    expect((await handleScan(d)).status).toBe(422);
    expect(d.refund).toHaveBeenCalledOnce();
    expect(d.markFailed).toHaveBeenCalledWith('processing', 'Struk tidak terbaca');
  }
});

it('gangguan lain: refund, failed, 502', async () => {
  const d = deps(fail(new Error('unduh foto gagal')));
  expect((await handleScan(d)).status).toBe(502);
  expect(d.refund).toHaveBeenCalledOnce();
  expect(d.markFailed).toHaveBeenCalledWith('processing', expect.any(String));
});

it('gagal simpan item: refund dan status needs_review dijadikan failed', async () => {
  const d = deps({ saveItems: async () => { throw new Error('simpan item gagal'); } });
  expect((await handleScan(d)).status).toBe(502);
  expect(d.refund).toHaveBeenCalledOnce();
  expect(d.markFailed).toHaveBeenCalledWith('needs_review', expect.any(String));
});

it('kalah cepat dari permintaan lain: refund, hasil lama tidak ditimpa', async () => {
  const d = deps({ claim: async () => false });
  expect((await handleScan(d)).status).toBe(409);
  expect(d.refund).toHaveBeenCalledOnce();
  expect(d.saveItems).not.toHaveBeenCalled();
  expect(d.markFailed).not.toHaveBeenCalled();
});
