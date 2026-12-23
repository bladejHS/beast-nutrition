/* The five scenarios of Table 3.4 (Muscle Ladder ch. 3): the scale, the strength and the waist read together say
   whether what changes is muscle or fat. Strength comes from the weights lifted in RUNG, or else from the check-in's own
   1–10 score. Pure. */
import type { Week } from './review.ts';

export type Strength = 'up' | 'flat' | 'down';

/** 7 or more, or better than last time, is strength going up; 3 or less, or two points lost, is strength going down. */
export function strengthOf(now: number | undefined, before: number | undefined): Strength | null {
  if (now == null) return null;
  if (now <= 3 || (before != null && now <= before - 2)) return 'down';
  return now >= 7 || (before != null && now > before) ? 'up' : 'flat';
}

/** The same from what was really lifted, % over a month. A good month in a deficit moves little, and one bad week is not
 *  yet muscle lost: so it goes up from 1%, and down only from 2%. */
export const strengthBy = (pct: number): Strength => (pct >= 1 ? 'up' : pct <= -2 ? 'down' : 'flat');

/** The weekly change of the averages, % of body weight, over the last finished weeks (up to four). */
export function weeklyChange(weeks: Week[]): number | null {
  const last = weeks.slice(-4), a = last[0], b = last.at(-1);
  if (!a || !b || a === b) return null;
  const span = (Date.parse(b.start) - Date.parse(a.start)) / (7 * 864e5);
  return span > 0 ? ((b.avg - a.avg) / a.avg / span) * 100 : null;
}

export interface Scenario { n: 1 | 2 | 3 | 4 | 5; title: string; text: string; good: boolean }

const SCENARIOS: Record<Scenario['n'], Scenario> = {
  1: { n: 1, title: 'Masă curată', text: 'Forța crește și greutatea urcă în ritmul dorit. Continui la fel.', good: true },
  2: { n: 2, title: 'Slăbire cu mușchii păstrați', text: 'Greutatea scade în ritm, iar forța se ține. Continui la fel.', good: true },
  3: { n: 3, title: 'Recompoziție', text: 'Forța crește, iar greutatea stă: mușchi în plus și grăsime în minus. Continui la fel.', good: true },
  4: { n: 4, title: 'Masă cu prea multă grăsime', text: 'Greutatea urcă prea repede, iar o parte e grăsime. Când ritmul se confirmă, aplicația scade singură caloriile cu 5%.', good: false },
  5: { n: 5, title: 'Slăbire cu pierdere de mușchi', text: 'Greutatea scade prea repede și forța cade odată cu ea. Când ritmul se confirmă, aplicația adaugă singură 5% la calorii; tu ține proteinele sus și odihnește-te.', good: false },
};

/** `rate` in % a week, `waist` the change in cm since the last check-in (null when it was not measured). A centimetre
 *  or more on the waist is almost surely fat. Null when the signs do not make one of the five. */
export function scenario(rate: number | null, strength: Strength | null, waist: number | null): Scenario | null {
  if (rate == null || strength == null) return null;
  if (rate > 0.5 && (waist == null || waist > 1)) return SCENARIOS[4];
  if (rate < -1 && strength === 'down') return SCENARIOS[5];
  if (Math.abs(rate) <= 0.25 && strength === 'up' && (waist == null || waist <= 0)) return SCENARIOS[3];
  if (rate < -0.25 && strength !== 'down') return SCENARIOS[2];
  if (rate > 0 && strength === 'up') return SCENARIOS[1];
  return null;
}
