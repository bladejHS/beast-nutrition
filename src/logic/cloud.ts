/* NUTRIX ↔ HYBRID through Supabase (2026-12-13; project "workshift"), without accounts: the user wanted no e-mail and the
   code typed only once. HYBRID makes a random link code; pasted here once, it reads HYBRID's row and keeps NUTRIX's own
   row next to it. The cloud reaches the rows only through sync_put / sync_get, which store the code's SHA-256. */
export const CLOUD_URL = 'https://djbxltgdxaxvuvxdaivx.supabase.co';
const API_KEY = 'sb_publishable_xBN03Tq9_tLZy2hNtgkEUA_jtDF0wr8';
const CODE_KEY = 'nutrix:link';
const SYNC_KEY = 'nutrix:sync';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export type App = 'hybrid' | 'nutrix';
export interface SyncInfo { modified: number; pushed: number; at: number; day: string }
export interface Row { data: unknown; updated_at: string }

export class CloudError extends Error {
  readonly status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

function readJson(k: string): unknown {
  try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; }
}
function writeJson(k: string, v: unknown) {
  try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full: the next save retries */ }
}

/** XXXX-XXXX-XXXX-XXXX, or null when the text is not a HYBRID link code. */
export function normalizeCode(raw: unknown): string | null {
  const c = String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== 16 || ![...c].every((ch) => ALPHABET.includes(ch))) return null;
  return [c.slice(0, 4), c.slice(4, 8), c.slice(8, 12), c.slice(12)].join('-');
}
export function linkCode(): string | null { try { return normalizeCode(localStorage.getItem(CODE_KEY)); } catch { return null; } }
export function setLinkCode(code: string | null) {
  try { if (code) localStorage.setItem(CODE_KEY, code); else localStorage.removeItem(CODE_KEY); } catch { /* storage blocked: the link stays off */ }
  writeJson(SYNC_KEY, null);
}

export function syncInfo(): SyncInfo {
  const v = readJson(SYNC_KEY);
  return isRec(v) ? { modified: num(v['modified']), pushed: num(v['pushed']), at: num(v['at']), day: str(v['day']) } : { modified: 0, pushed: 0, at: 0, day: '' };
}
export const setSyncInfo = (patch: Partial<SyncInfo>) => writeJson(SYNC_KEY, { ...syncInfo(), ...patch });

/** After reading the cloud: its copy is taken when another device saved it after both our last sending and our last
 *  change; ours goes there when it changed since, when there is none yet, and once a day. `at`: when the copy was saved. */
export function verdict(at: number, info: SyncInfo, today: string): 'take' | 'send' | 'rest' {
  if (at > info.pushed && at > info.modified) return 'take';
  return !at || info.modified > info.pushed || info.day !== today ? 'send' : 'rest';
}

async function rpc(fn: string, body: unknown): Promise<unknown> {
  const res = await fetch(`${CLOUD_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) throw new CloudError((isRec(data) && str(data['message'])) || `HTTP ${res.status}`, res.status);
  return data;
}

export async function pull(app: App, code = linkCode()): Promise<Row | null> {
  if (!code) return null;
  const rows = await rpc('sync_get', { p_key: code, p_app: app });
  const first: unknown = Array.isArray(rows) ? rows[0] : null;
  return isRec(first) ? { data: first['data'], updated_at: str(first['updated_at']) } : null;
}

export async function push(app: App, data: unknown, code = linkCode()): Promise<boolean> {
  if (!code) return false;
  await rpc('sync_put', { p_key: code, p_app: app, p_data: data });
  return true;
}
