/** Alur scan struk setelah pengguna dikenali. Akses luar lewat `deps` agar alur kuota bisa diuji tanpa jaringan. */
import { AiError } from './ai.ts';
import { parseReceipt, receiptWarnings, type ParsedReceipt } from './receipt.ts';

export interface ScanDeps {
  limit: number;
  getStatus(): Promise<string | null>;
  /** null = batas harian tercapai. */
  consume(): Promise<number | null>;
  refund(): Promise<void>;
  /** Unduh foto lalu minta model membacanya. */
  extract(): Promise<unknown>;
  /** Pindahkan processing -> needs_review beserta hasilnya. false = sudah diproses permintaan lain. */
  claim(receipt: ParsedReceipt): Promise<boolean>;
  saveItems(receipt: ParsedReceipt): Promise<void>;
  markFailed(from: 'processing' | 'needs_review', message: string): Promise<void>;
  /** Pesan teknis singkat; tanpa isi struk. */
  logError(message: string): void;
}

export interface ScanResult {
  status: number;
  body: { error?: string; limit?: number; status?: string; warnings?: string[] };
}

export async function handleScan(deps: ScanDeps): Promise<ScanResult> {
  const current = await deps.getStatus();
  if (current === null) return { status: 404, body: { error: 'not_found' } };
  if (current !== 'processing') return { status: 409, body: { error: 'already_processed' } };

  if ((await deps.consume()) === null) return { status: 429, body: { error: 'daily_limit', limit: deps.limit } };

  let claimed = false;
  try {
    const receipt = parseReceipt(await deps.extract());
    if (!receipt) throw new AiError('unreadable', 'struk tidak terbaca');
    claimed = await deps.claim(receipt);
    if (!claimed) {
      await deps.refund();
      return { status: 409, body: { error: 'already_processed' } };
    }
    await deps.saveItems(receipt);
    return { status: 200, body: { status: 'needs_review', warnings: receiptWarnings(receipt) } };
  } catch (e) {
    const kind = e instanceof AiError ? e.kind : 'failed';
    deps.logError(e instanceof Error ? e.message : 'error');
    await deps.refund();
    // Status tetap processing agar struk yang sama bisa dicoba lagi.
    if (kind === 'busy') return { status: 503, body: { error: 'ai_busy' } };
    await deps.markFailed(
      claimed ? 'needs_review' : 'processing',
      kind === 'unreadable' ? 'Struk tidak terbaca' : 'Layanan scan sedang bermasalah',
    );
    return kind === 'unreadable'
      ? { status: 422, body: { error: 'unreadable' } }
      : { status: 502, body: { error: 'scan_failed' } };
  }
}
