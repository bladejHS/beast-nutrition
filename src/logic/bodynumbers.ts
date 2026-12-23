/* Two readings of the body for Rapoarte, from the Muscle Ladder: where a day's calories go (fig. 14.1) and the weight
   at which the abs show (ch. 5). Pure. */
import type { Sex } from './calc.ts';

export interface Burn { bmr: number; tef: number; move: number }

/** What digestion costs: 20–30% of the protein's own calories, 5–10% of the carbs', 0–3% of the fat's. */
const TEF = { p: 0.25, c: 0.075, f: 0.02 };
/** Even a day in a chair has some movement in it. */
const MOVE_MIN = 0.05;

/** The total is what the data shows, so the parts bend to it: the resting formula gives way first when they do not fit. */
export function burnSplit(total: number, bmr: number, m: { p: number; c: number; f: number }): Burn {
  const tef = Math.round(m.p * 4 * TEF.p + m.c * 4 * TEF.c + m.f * 9 * TEF.f);
  const move = Math.round(Math.max(total * MOVE_MIN, total - bmr - tef));
  return { bmr: Math.max(0, Math.round(total - tef - move)), tef, move };
}

/** Body fat at which the abs are guessed, and at which they are clear. */
export const ABS: Record<Sex, { hint: number; clear: number }> = { m: { hint: 20, clear: 10 }, f: { hint: 28, clear: 18 } };

/** A quarter of what is lost is lean mass, as in auto.ts estimateBf, so the two cards agree. */
const FAT_OF_LOSS = 0.75;

/** The weight at `target` % body fat, or null when it is already there. */
export function weightAtBf(kg: number, bf: number, target: number): number | null {
  if (bf <= target) return null;
  return kg - ((kg * (bf - target)) / 100) / (FAT_OF_LOSS - target / 100);
}
