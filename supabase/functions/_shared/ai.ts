/** Satu-satunya berkas yang tahu penyedia model (Google Gemini). Ganti penyedia = ubah berkas ini dan secret. */
declare const Deno: { env: { get(name: string): string | undefined } };

// Di bawah batas Edge Function (150 detik tanpa respons = 504).
export const TIMEOUT_MS = 60_000;
// Dua percobaan x 60 detik + jeda tetap di bawah 150 detik.
export const RETRY_DELAY_MS = 2_000;

/** busy = batas Gemini habis (429) atau server Gemini sibuk (500/502/503/504); unreadable = diblokir atau bukan JSON; failed = gangguan lain. */
export type AiErrorKind = 'busy' | 'unreadable' | 'failed';

export class AiError extends Error {
  kind: AiErrorKind;
  constructor(kind: AiErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

/** Kirim gambar (base64) dan kembalikan JSON mentah dari model. Pemanggil wajib memvalidasi hasilnya. */
export async function extractReceipt(image: string, mime: string, prompt: string, schema: object): Promise<unknown> {
  const key = Deno.env.get('GEMINI_API_KEY');
  const model = Deno.env.get('GEMINI_MODEL');
  if (!key || !model) throw new AiError('failed', 'secret GEMINI_API_KEY atau GEMINI_MODEL belum diisi');

  const request = {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: prompt }] },
      contents: [
        { role: 'user', parts: [{ inlineData: { mimeType: mime, data: image } }, { text: 'Ekstrak struk ini.' }] },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: schema,
        // LOW didukung gemini-3.5-flash-lite (bawaan) dan gemini-3.8-flash.
        thinkingConfig: { thinkingLevel: 'LOW' },
      },
    }),
  };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  let body = '';
  for (let attempt = 1; ; attempt++) {
    const started = Date.now();
    let status = 0;
    let ok = false;
    try {
      const res = await fetch(url, { ...request, signal: AbortSignal.timeout(TIMEOUT_MS) });
      ({ status, ok } = res);
      // Isi balasan error sengaja tidak dibaca agar tidak masuk log.
      if (ok) body = await res.text();
    } catch (e) {
      const timedOut = e instanceof Error && e.name === 'TimeoutError';
      throw new AiError('failed', timedOut ? 'gemini timeout' : 'gemini tidak terhubung');
    } finally {
      // Hanya durasi; tanpa isi struk atau key.
      console.log('gemini', `${Date.now() - started}ms`);
    }
    if (ok) break;
    if (status === 429) throw new AiError('busy', 'gemini 429');
    // Server Gemini sibuk/gangguan sementara: ulang sekali, lalu anggap sibuk (tidak menandai struk gagal).
    if ([500, 502, 503, 504].includes(status)) {
      if (attempt === 1) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
        continue;
      }
      throw new AiError('busy', `gemini ${status}`);
    }
    throw new AiError('failed', `gemini ${status}`);
  }

  try {
    const candidate = JSON.parse(body).candidates[0];
    if (candidate.finishReason !== 'STOP') throw new Error('tidak selesai');
    const text = candidate.content.parts
      .filter((p: { thought?: boolean; text?: string }) => !p.thought && typeof p.text === 'string')
      .map((p: { text: string }) => p.text)
      .join('');
    return JSON.parse(text);
  } catch {
    throw new AiError('unreadable', 'jawaban model kosong, diblokir, atau bukan JSON');
  }
}
