/* The opened book on this phone: the code, the fingerprint of the published pack and its content. Kept apart from the
   app's state on purpose: neither the backup file nor the account's copy ever carries it. */
import { cleanCode, openPack, parsePack, type BookPack } from './book.ts';

const KEY = 'nutrix:book';
interface Saved { code: string; hash: string; pack: BookPack }

function read(): Saved | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (typeof raw !== 'object' || raw === null || !('code' in raw) || !('hash' in raw) || !('pack' in raw)) return null;
    return typeof raw.code === 'string' && typeof raw.hash === 'string' ? { code: raw.code, hash: raw.hash, pack: parsePack(raw.pack) } : null;
  } catch {
    return null;
  }
}

export const savedPack = (): BookPack | null => read()?.pack ?? null;

async function download(url: string): Promise<{ file: ArrayBuffer; hash: string }> {
  const res = await fetch(url).catch(() => null);
  if (!res?.ok) throw new Error('Pachetul cărții nu s-a descărcat. Încearcă din nou cu internet.');
  const file = await res.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', file));
  return { file, hash: [...digest].map((b) => b.toString(16).padStart(2, '0')).join('') };
}

/** Opens the pack with the code and keeps it. `kept` is false when the phone refused to store it: open, but only now. */
export async function unlock(url: string, code: string): Promise<{ pack: BookPack; kept: boolean }> {
  const { file, hash } = await download(url);
  const pack = await openPack(file, code);
  let kept = true;
  try { localStorage.setItem(KEY, JSON.stringify({ code: cleanCode(code), hash, pack })); } catch { kept = false; }
  return { pack, kept };
}

/** A newer pack published since: opened with the same code. Null when nothing changed or it could not be read. */
export async function refresh(url: string): Promise<BookPack | null> {
  const saved = read();
  if (!saved) return null;
  try {
    const { file, hash } = await download(url);
    if (hash === saved.hash) return null;
    const pack = await openPack(file, saved.code);
    localStorage.setItem(KEY, JSON.stringify({ code: saved.code, hash, pack }));
    return pack;
  } catch {
    return null;
  }
}

/** Removes the book from the phone and returns the way to put it back. */
export function forget(): () => void {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); localStorage.removeItem(KEY); } catch { /* storage blocked: nothing was kept anyway */ }
  return () => { try { if (raw != null) localStorage.setItem(KEY, raw); } catch { /* no room any more: the code opens it again */ } };
}
