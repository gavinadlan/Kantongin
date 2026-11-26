// Uji lokal: bagian permintaan generateContent mana yang membuat Gemini lambat atau 503.
// Pakai: GEMINI_API_KEY=... GEMINI_MODEL=gemini-3.8-flash node scripts/gemini-probe.mjs struk.jpg
// Hanya mencetak nama varian, status HTTP, lama, dan hasil parseReceipt. Key dan isi balasan tidak pernah dicetak.
import { readFileSync } from 'node:fs';
import { buildPrompt, parseReceipt, receiptJsonSchema } from '../supabase/functions/_shared/receipt.ts';

const key = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL;
const file = process.argv[2];
if (!key || !model || !file) {
  console.error('Perlu env GEMINI_API_KEY dan GEMINI_MODEL, serta path foto JPEG sebagai argumen.');
  process.exit(1);
}

// Kategori bawaan dari 0001_init.sql; fungsi asli memakai kategori pengguna, yang biasanya sama.
const prompt = buildPrompt([
  'Makan & Minum', 'Belanja Harian', 'Transportasi', 'Tagihan & Utilitas', 'Hiburan',
  'Kesehatan', 'Pendidikan', 'Belanja Online', 'Langganan', 'Lainnya',
]);
const image = readFileSync(file).toString('base64');
const contents = [
  { role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data: image } }, { text: 'Ekstrak struk ini.' }] },
];
const system = { systemInstruction: { parts: [{ text: prompt }] } };
const json = { responseMimeType: 'application/json' };
const schema = { ...json, responseJsonSchema: receiptJsonSchema };

const variants = [
  ['A gambar + teks', { contents }],
  ['B + systemInstruction', { ...system, contents }],
  ['C + responseMimeType', { ...system, contents, generationConfig: json }],
  ['D + responseJsonSchema', { ...system, contents, generationConfig: schema }],
  ['E + thinkingLevel LOW', { ...system, contents, generationConfig: { ...schema, thinkingConfig: { thinkingLevel: 'LOW' } } }],
];

/** Sama seperti extractReceipt; A dan B tanpa mode JSON boleh membungkus jawaban dengan ```json. */
function passes(body) {
  try {
    const candidate = JSON.parse(body).candidates[0];
    if (candidate.finishReason !== 'STOP') return false;
    const text = candidate.content.parts
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('')
      .replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '');
    return parseReceipt(JSON.parse(text)) !== null;
  } catch {
    return false;
  }
}

const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
for (const [name, body] of variants) {
  const started = Date.now();
  let status;
  let ok = false;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
    status = res.status;
    const text = await res.text();
    ok = res.ok && passes(text);
  } catch (e) {
    status = e?.name === 'TimeoutError' ? 'timeout' : 'jaringan';
  }
  console.log(`${name.padEnd(24)} status=${status} ${Date.now() - started}ms parseReceipt=${ok ? 'lolos' : 'gagal'}`);
}
