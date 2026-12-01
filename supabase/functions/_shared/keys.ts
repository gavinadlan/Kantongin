/** Kunci API baru berupa kamus JSON; proyek lama hanya punya satu kunci. */
export function apiKey(dictionary: string, legacy: string): string {
  const keys = Deno.env.get(dictionary);
  const key = (keys && JSON.parse(keys).default) || Deno.env.get(legacy);
  if (!key) throw new Error(`${dictionary} kosong`);
  return key;
}
