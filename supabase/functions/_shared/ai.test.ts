import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { extractReceipt } from './ai';

const fetchMock = vi.fn();
let env: Record<string, string>;

beforeEach(() => {
  env = { GEMINI_API_KEY: 'kunci-uji', GEMINI_MODEL: 'model-uji' };
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('Deno', { env: { get: (name: string) => env[name] } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const run = () => extractReceipt('AAAA', 'image/jpeg', 'prompt', { type: 'object' });
const reply = (parts: object[], finishReason = 'STOP') =>
  fetchMock.mockResolvedValue(Response.json({ candidates: [{ finishReason, content: { parts } }] }));

it('key di header, bukan URL; tanpa parameter sampling', async () => {
  reply([{ text: '{"total":1}' }]);
  expect(await run()).toEqual({ total: 1 });
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/model-uji:generateContent');
  expect(init.headers['x-goog-api-key']).toBe('kunci-uji');
  expect(init.body).not.toContain('kunci-uji');
  expect(init.signal).toBeInstanceOf(AbortSignal);
  const body = JSON.parse(init.body);
  expect(body.contents[0].parts[0]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } });
  expect(body.generationConfig).toEqual({
    responseMimeType: 'application/json',
    responseJsonSchema: { type: 'object' },
    thinkingConfig: { thinkingLevel: 'LOW' },
  });
});

it('menggabung potongan teks dan melewati isi berpikir', async () => {
  reply([{ text: 'pikir', thought: true }, { text: '{"total":' }, { text: '2}' }]);
  expect(await run()).toEqual({ total: 2 });
});

it('429 = busy, status lain = failed', async () => {
  fetchMock.mockResolvedValue(new Response('', { status: 429 }));
  await expect(run()).rejects.toMatchObject({ kind: 'busy' });
  fetchMock.mockResolvedValue(new Response('', { status: 500 }));
  await expect(run()).rejects.toMatchObject({ kind: 'failed', message: 'gemini 500' });
});

it('timeout, jaringan, dan secret kosong = failed', async () => {
  fetchMock.mockRejectedValue(new DOMException('x', 'TimeoutError'));
  await expect(run()).rejects.toMatchObject({ kind: 'failed', message: 'gemini timeout' });
  fetchMock.mockRejectedValue(new TypeError('x'));
  await expect(run()).rejects.toMatchObject({ kind: 'failed' });
  fetchMock.mockReset();
  delete env.GEMINI_API_KEY;
  await expect(run()).rejects.toMatchObject({ kind: 'failed' });
  expect(fetchMock).not.toHaveBeenCalled();
});

it('diblokir, terpotong, atau bukan JSON = unreadable', async () => {
  fetchMock.mockResolvedValue(Response.json({ promptFeedback: { blockReason: 'SAFETY' } }));
  await expect(run()).rejects.toMatchObject({ kind: 'unreadable' });
  reply([{ text: '{"total":1}' }], 'MAX_TOKENS');
  await expect(run()).rejects.toMatchObject({ kind: 'unreadable' });
  reply([{ text: 'maaf' }]);
  await expect(run()).rejects.toMatchObject({ kind: 'unreadable' });
});
