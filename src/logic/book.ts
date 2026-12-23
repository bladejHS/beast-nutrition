/* The book, for its owner (2026-12-23, the user: "vreau sa punctezi fiecare parte din carte si sa o adaugi in nutrix"):
   the nutrition chapters of "The Muscle Ladder", point by point. The site is public, so the pack is published encrypted
   (AES-GCM, the key from PBKDF2 over a long random code); the code typed once opens it, and the content stays on the
   phone. Pure, apart from the platform's WebCrypto. */

export type BookItem =
  | { k: 'p'; t: string }
  | { k: 't'; t: string; rows: string[][] }
  | { k: 'n'; t: string; to: string };

/** `i` is the section's place in the printed chapter: the training ones are left out, and links and read marks still hold. */
export interface BookSection { i: number; t: string; en: string; page: string; items: BookItem[] }
export interface BookChapter { n: number; t: string; en: string; pages: string; sections: BookSection[] }
export interface BookPack { v: 1; built: string; chapters: BookChapter[] }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const records = (v: unknown) => (Array.isArray(v) ? v.filter(isRecord) : []);

function parseItem(x: Record<string, unknown>): BookItem | null {
  const t = str(x['t']);
  switch (x['k']) {
    case 'p': return { k: 'p', t };
    case 't': return { k: 't', t, rows: Array.isArray(x['rows']) ? x['rows'].map(strs) : [] };
    case 'n': return { k: 'n', t, to: str(x['to']) };
    default: return null;
  }
}

export function parsePack(raw: unknown): BookPack {
  if (!isRecord(raw) || raw['v'] !== 1 || !Array.isArray(raw['chapters'])) throw new Error('Pachetul cărții nu poate fi citit.');
  return {
    v: 1, built: str(raw['built']),
    chapters: records(raw['chapters']).map((c) => ({
      n: num(c['n']), t: str(c['t']), en: str(c['en']), pages: str(c['pages']),
      sections: records(c['sections']).map((s, at) => ({ i: typeof s['i'] === 'number' ? s['i'] : at, t: str(s['t']), en: str(s['en']), page: str(s['page']), items: records(s['items']).map(parseItem).filter((i): i is BookItem => i != null) })),
    })),
  };
}

/** The code as typed, without case, spaces or dashes. */
export const cleanCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

const MAGIC = 'RBK1';
const HEAD = 36;

/** Decrypts a pack: 4 bytes of magic, 4 of iterations, 16 of salt, 12 of nonce, then the ciphertext. */
export async function openPack(file: ArrayBuffer, code: string): Promise<BookPack> {
  if (file.byteLength <= HEAD || new TextDecoder().decode(file.slice(0, 4)) !== MAGIC) throw new Error('Pachetul cărții lipsește sau e stricat.');
  const iterations = new DataView(file).getUint32(4);
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(cleanCode(code)), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: file.slice(8, 24), iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: file.slice(24, HEAD) }, key, file.slice(HEAD));
  } catch {
    throw new Error('Codul nu se potrivește. Verifică fiecare literă și cifră.');
  }
  const raw: unknown = JSON.parse(new TextDecoder().decode(plain));
  return parsePack(raw);
}

/** An escaped table cell with its ranges and "sets × reps" kept whole: split at the dash, "8–10" is hard to read. */
export const keepWhole = (html: string) => html.replace(/(^|[^\d.])((?:\d{1,2} × )?\d{1,3}(?:,\d+)?–\d{1,3}(?:,\d+)?%?|\d{1,2} × \d{1,3})(?!\.?\d)/g, '$1<span class="nb">$2</span>');

/** Text without diacritics and case, for the search. */
export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export interface Hit { chapter: number; section: number; title: string; text: string }

const itemText = (i: BookItem): string => (i.k === 't' ? [i.t, ...i.rows.map((r) => r.join(' · '))].join(' — ') : i.t);

/** Points that hold every word of the query, title matches first. */
export function searchBook(pack: BookPack, query: string, max = 40): Hit[] {
  const words = plain(query).split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  const inTitle: Hit[] = [], inText: Hit[] = [];
  for (const c of pack.chapters) for (const s of c.sections) {
    const at = { chapter: c.n, section: s.i, title: s.t }, title = plain(`${s.t} ${s.en}`);
    if (words.every((w) => title.includes(w))) inTitle.push({ ...at, text: s.items[0] ? itemText(s.items[0]) : '' });
    for (const i of s.items) {
      const text = itemText(i), hay = plain(text);
      if (words.every((w) => hay.includes(w))) inText.push({ ...at, text });
    }
  }
  return [...inTitle, ...inText].slice(0, max);
}
