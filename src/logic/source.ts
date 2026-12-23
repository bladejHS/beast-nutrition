/* Which training app the linked code belongs to (2026-12-23): HYBRID or RUNG, one at a time. Both send the same feed;
   RUNG's row says `app: 'rung'` and also carries the nights slept and how much the big lifts moved. */
import { FEED_KEY } from './hybridfeed.ts';
import { addDays } from './review.ts';

type Store = { getItem(k: string): string | null };
export type TrainingApp = 'HYBRID' | 'RUNG';

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function row(store: Store): Record<string, unknown> | null {
  try { const v: unknown = JSON.parse(store.getItem(FEED_KEY) ?? 'null'); return isRec(v) ? v : null; } catch { return null; }
}

/** The app the kept feed came from, or null before the first one. */
export function trainingApp(store: Store): TrainingApp | null {
  const r = row(store);
  return r ? (r['app'] === 'rung' ? 'RUNG' : 'HYBRID') : null;
}

/** The big lifts in RUNG, %: the last four weeks against the four before. Null when it has too few sessions to tell, or
 *  sent nothing for two weeks. */
export function feedStrength(store: Store, today: string): number | null {
  const feed = row(store)?.['feed'];
  if (!isRec(feed)) return null;
  const by = feed['strength'], at = feed['today'];
  return typeof by === 'number' && Number.isFinite(by) && typeof at === 'string' && at >= addDays(today, -14) ? by : null;
}

/** Hours slept by night, from the feed. */
export function feedSleep(store: Store): Record<string, number> {
  const feed = row(store)?.['feed'];
  const nights = isRec(feed) ? feed['sleep'] : null;
  if (!isRec(nights)) return {};
  return Object.fromEntries(Object.entries(nights).flatMap(([d, h]) => (/^\d{4}-\d{2}-\d{2}$/.test(d) && typeof h === 'number' && h > 0 && h <= 16 ? [[d, h] as const] : [])));
}
