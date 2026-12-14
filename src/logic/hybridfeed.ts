/* HYBRID's feed (2026-12-13): HYBRID uploads its plan around today, what was done, readiness and weigh-ins to the cloud
   (Supabase, table app_sync, row "hybrid"); screens/account.ts keeps the last copy here. Everything is checked on the way
   in: a damaged or foreign copy is ignored and the app falls back to the All Rounder week. */
import type { Logged, Session } from './training.ts';

export const FEED_KEY = 'nutrix:hybrid-feed';

export interface HybridEvent { date: string; name: string; type: 'selection' | 'endurance' | 'other' }
export interface FeedDay { title: string; rest: boolean; sessions: Session[] }
export interface Readiness { date: string; cns: number; musc: number; overall: number; state: string }
export interface HybridFeed {
  today: string;
  start: string | null;
  days: Record<string, FeedDay>;
  log: Record<string, Logged[]>;
  readiness: Readiness | null;
  body: { date: string; kg: number }[];
  /** A test or selection set in HYBRID (2026-12-14). type: selection | endurance | other. */
  event: HybridEvent | null;
  /** HYBRID's heat acclimatization, when the athlete started it. */
  heat: { start: string; day: number; active: boolean } | null;
  /** Threshold watts per machine. */
  ftp: { machine: string; name: string; w: number }[];
  /** The 12-minute test's threshold speed, km/h. */
  run: { thrKmh: number } | null;
  /** HYBRID's deload or taper week. */
  deload: boolean;
  /** When HYBRID saved this copy, ms. */
  savedAt: number;
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

function session(v: unknown): Session | null {
  if (!isRec(v)) return null;
  const id = str(v['id']), name = str(v['name']), kind = str(v['kind']), min = num(v['min']);
  if (!id || !name || !kind || min == null) return null;
  const focus = str(v['focus']);
  const part = v['part'] === 'am' || v['part'] === 'pm' ? v['part'] : undefined;
  return { id, name, kind, min, ...(focus ? { focus } : {}), ...(part ? { part } : {}) };
}

function logged(v: unknown): Logged | null {
  if (!isRec(v)) return null;
  const name = str(v['name']), kind = str(v['kind']), min = num(v['min']);
  if (!name || !kind || min == null) return null;
  const block = str(v['block']), rpe = num(v['rpe']);
  return { name, kind, min, ...(block ? { block } : {}), ...(rpe ? { rpe } : {}) };
}

const present = <T>(v: T | null): v is T => v !== null;

/** The feed inside HYBRID's cloud row (`{ savedAt, feed }`), or null when it is not one. */
export function parseFeed(row: unknown): HybridFeed | null {
  if (!isRec(row) || !isRec(row['feed'])) return null;
  const f = row['feed'];
  const today = str(f['today']);
  if (!today || !isDate(today) || !isRec(f['days'])) return null;
  const days: Record<string, FeedDay> = {};
  for (const [d, raw] of Object.entries(f['days'])) {
    if (!isDate(d) || !isRec(raw) || !Array.isArray(raw['sessions'])) continue;
    days[d] = { title: str(raw['title']) ?? '', rest: raw['rest'] === true, sessions: raw['sessions'].map(session).filter(present) };
  }
  const log: Record<string, Logged[]> = {};
  if (isRec(f['log'])) for (const [d, raw] of Object.entries(f['log'])) if (isDate(d) && Array.isArray(raw)) log[d] = raw.map(logged).filter(present);
  const r = f['readiness'];
  const readiness = isRec(r) && str(r['date']) && num(r['cns']) != null && num(r['musc']) != null && num(r['overall']) != null
    ? { date: str(r['date']) ?? today, cns: num(r['cns']) ?? 0, musc: num(r['musc']) ?? 0, overall: num(r['overall']) ?? 0, state: str(r['state']) ?? '' }
    : null;
  const w = f['weight'];
  const body = isRec(w) && Array.isArray(w['body'])
    ? w['body'].flatMap((b) => { if (!isRec(b)) return []; const date = str(b['date']), kg = num(b['kg']); return date && isDate(date) && kg && kg > 30 && kg < 300 ? [{ date, kg }] : []; })
    : [];
  const start = str(f['start']);
  const e = f['event'];
  const et = isRec(e) ? str(e['type']) : null;
  const ed = isRec(e) ? str(e['date']) : null;
  const event: HybridEvent | null = isRec(e) && ed && isDate(ed)
    ? { date: ed, name: str(e['name']) ?? 'Test', type: et === 'selection' || et === 'endurance' ? et : 'other' } : null;
  const h = f['heat'];
  const hs = isRec(h) ? str(h['start']) : null;
  const heat = isRec(h) && hs && isDate(hs) ? { start: hs, day: num(h['day']) ?? 0, active: h['active'] === true } : null;
  const ftp = Array.isArray(f['ftp']) ? f['ftp'].flatMap((x) => { if (!isRec(x)) return []; const m = str(x['machine']), w = num(x['w']); return m && w && w > 20 && w < 1000 ? [{ machine: m, name: str(x['name']) ?? m, w }] : []; }) : [];
  const ph = f['phase'];
  const deload = isRec(ph) && ph['deload'] === true;
  const rr = f['run']; const thrKmh = isRec(rr) ? num(rr['thrKmh']) : null;
  const run = thrKmh && thrKmh > 3 && thrKmh < 30 ? { thrKmh } : null;
  return { today, start: start && isDate(start) ? start : null, days, log, readiness, body, event, heat, ftp, run, deload, savedAt: num(row['savedAt']) ?? 0 };
}

export function readFeed(store: { getItem(k: string): string | null }): HybridFeed | null {
  try { const raw = store.getItem(FEED_KEY); return raw ? parseFeed(JSON.parse(raw)) : null; } catch { return null; }
}

const shift = (date: string, n: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const mondayOf = (date: string) => shift(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7));

/** The week around `today` (Monday = 0). A weekday the feed has no date for in this week takes the latest one it has. */
export function weekOf(feed: HybridFeed, today: string): Session[][] {
  const mon = mondayOf(today);
  const dates = Object.keys(feed.days).sort();
  return Array.from({ length: 7 }, (_, i) => {
    const exact = feed.days[shift(mon, i)];
    if (exact) return exact.sessions;
    const same = dates.filter((d) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7 === i).at(-1);
    return same ? feed.days[same]?.sessions ?? [] : [];
  });
}
