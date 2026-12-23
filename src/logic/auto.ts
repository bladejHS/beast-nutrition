/* What the app decides on its own (2026-12-23, on the engine of "The Muscle Ladder", ch. 3 and 14). Pure, so each rule
   can be tested; weekly.ts applies them once a day and logs each change with an undo.
   - the rate: 0.5–1% of the weight a week, faster with more fat to lose, or what the goal's date asks for;
   - the refeeds (Table 14.3): none at the start, one a week after 8 weeks of deficit or when the check-in shows the
     diet wearing the user down, two when lean, where the book says they help most; the week's average stays;
   - the phase: out of the deficit at the goal, or before the selection; a stop of 4 weeks at maintenance when the
     calories would go under the floor; back to the deficit after it, while the goal is still ahead. */
import { addDays, mondayOf, type CheckIn } from './review.ts';
import type { Plan, RefeedCount, Sex } from './calc.ts';

/** Plans of the Muscle Ladder engine use refeed days, not scheduled weeks at maintenance. */
export const AUTO_BREAKS = null;
/** Weeks of deficit before the first weekly refeed. */
export const REFEED_AFTER_WEEKS = 8;
/** How long a stop at maintenance lasts when the deficit has run out of room. */
export const HOLD_WEEKS = 4;
/** About a quarter of any weight loss is lean mass, so three quarters is fat (the review's "quarter rule"). */
const FAT_SHARE = 0.75;
/** Weight gained is never all muscle (Muscle Ladder ch. 3): half of it is counted as fat. */
const GAIN_FAT_SHARE = 0.5;

/** Body fat now, from where the plan started and the kilos lost or gained since. */
export function estimateBf(origin: { kg: number; bf: number }, kgNow: number): number {
  const moved = kgNow - origin.kg;
  const fat = (origin.kg * origin.bf) / 100 + moved * (moved < 0 ? FAT_SHARE : GAIN_FAT_SHARE);
  return Math.max(3, Math.round((fat / kgNow) * 1000) / 10);
}

/** 1% with a lot of fat to lose, 0.75% in between, 0.5% when lean: slower near the end protects the muscle. */
export function autoRate(sex: Sex, bf: number): number {
  const [mid, high] = sex === 'm' ? [15, 25] : [23, 32];
  return bf >= high ? 1 : bf >= mid ? 0.75 : 0.5;
}

/** Below this body fat the app does not start a cut by itself. */
export const leanEnough = (sex: Sex, bf: number) => bf < (sex === 'm' ? 12 : 20);

/** A check-in that says the diet is wearing the user down: hunger, energy or mood at 3 or less (10 = best). */
export function wornDown(c: CheckIn | undefined): string | null {
  if (!c) return null;
  if (c.hunger != null && c.hunger <= 3) return `foamea notată cu ${c.hunger} din 10`;
  if (c.energy != null && c.energy <= 3) return `energia notată cu ${c.energy} din 10`;
  if (c.mood != null && c.mood <= 3) return `dispoziția notată cu ${c.mood} din 10`;
  return null;
}

/** The Monday of an early break this week, or null: at least 3 weeks of deficit since the start or the last break. */
export function earlyBreak(plan: Plan, today: string, c: CheckIn | undefined, inBreak: (d: string) => boolean): string | null {
  if (plan.phase !== 'cut' || !wornDown(c)) return null;
  const mon = mondayOf(today);
  if (inBreak(mon)) return null;
  for (let w = 1; w <= 3; w++) if (inBreak(addDays(mon, -7 * w))) return null;
  if (addDays(plan.startDate, 21) > mon) return null;
  return mon;
}

/** Refeed days a week the app wants: 2 when lean, 1 after 8 weeks of deficit or when worn down, else 0. */
export function autoRefeeds(sex: Sex, bf: number, weeksInCut: number, worn: boolean): RefeedCount {
  const mid = sex === 'm' ? 15 : 23;
  if (bf < mid) return 2;
  return weeksInCut >= REFEED_AFTER_WEEKS || worn ? 1 : 0;
}
