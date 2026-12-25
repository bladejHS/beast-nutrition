/* Weekly check-in decisions (2026-12-20, the evidence review of December 2026): judged on two finished weeks of
   averages, never on one weigh-in; the rate stays between 0.5 and 1% a week; a stall is checked for water before any
   cut (a period, short sleep, stress, a waist that still drops), and every cut against the food log. Every step is 5%
   of carbs and fat; protein stays. */
import { GAIN, isBreakWeek, KCAL_PER_KG_WEEK, WEEKS_A_MONTH, type Gain, type Plan } from './calc.ts';

export interface Week { start: string; avg: number; n: number }

export interface CheckIn {
  waist?: number; hips?: number; bf?: number;
  adherence?: number; energy?: number; strength?: number; hunger?: number; mood?: number; stress?: number; sleep?: number;
  /** A period in the week can hide 2–4% of the weight in water. */
  period?: boolean;
  /** Weekly averages from the phone or watch: hours of sleep a night, steps a day. */
  sleepH?: number; steps?: number;
}

export type ScoreKey = 'adherence' | 'energy' | 'strength' | 'hunger' | 'mood' | 'stress' | 'sleep';

export interface Review {
  level: 'wait' | 'good' | 'watch' | 'act';
  title: string;
  body: string;
  /** Proposed change to carbs and fat, percent. */
  pct?: number;
  note?: string;
}

export const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const mondayOf = (date: string) => addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7));

/** Finished weeks with at least 3 weigh-ins, oldest first. */
export function finishedWeeks(weights: Record<string, number>, today: string): Week[] {
  const map = new Map<string, number[]>();
  for (const [d, kg] of Object.entries(weights)) {
    const w = mondayOf(d);
    map.set(w, [...(map.get(w) ?? []), kg]);
  }
  const current = mondayOf(today);
  return [...map.entries()]
    .filter(([w, list]) => w < current && list.length >= 3)
    .map(([start, list]) => ({ start, n: list.length, avg: list.reduce((a, b) => a + b, 0) / list.length }))
    .sort((a, b) => a.start.localeCompare(b.start));
}

const consecutive = (a: Week, b: Week) => addDays(a.start, 7) === b.start;

/** What makes a stall look like a plateau when it is not one. Each asks for one more check-in, not a cut. */
export function falsePlateau(c: CheckIn | undefined): string | null {
  if (!c) return null;
  if (c.period) return 'Ai avut menstruația săptămâna asta: retenția de apă poate ascunde 2–4% din greutate.';
  if (c.sleep != null && c.sleep <= 4) return `Ai notat somnul cu ${c.sleep} din 10: somnul slab ține apă și ridică foamea.`;
  // the stress score runs the other way: 10 means none at all
  if (c.stress != null && c.stress <= 3) return `Ai notat stresul cu ${c.stress} din 10 (10 = deloc): stresul mare ține apă.`;
  return null;
}

const comma = (v: number, digits: number) => v.toFixed(digits).replace('.', ',');

/** Weeks a surplus is judged on: Table 14.2 speaks of a month, and one week's gain is smaller than the scale's noise. */
const GAIN_WEEKS = 4;

/** A surplus (Table 14.2): four finished weeks in a row, turned into a monthly rate, against the range it aims for. */
function gainReview(gain: Gain, weeks: Week[]): Review {
  const { name, month } = GAIN[gain];
  const last = weeks.slice(-GAIN_WEEKS), a = last[0], b = last.at(-1);
  const inRow = last.length === GAIN_WEEKS && last.every((w, i) => { const p = last[i - 1]; return !p || consecutive(p, w); });
  if (!month || !a || !b || !inRow) return { level: 'wait', title: 'Strângem date', body: 'Un surplus se judecă pe patru săptămâni încheiate la rând, fiecare cu cel puțin 3 cântăriri: într-o lună greutatea urcă doar cu 0,5–1,5%, mai puțin decât apa dintr-o săptămână.' };
  const rate = ((b.avg - a.avg) / a.avg) * 100 * (WEEKS_A_MONTH / (GAIN_WEEKS - 1));
  const [lo, hi] = month;
  const said = `Ritmul e ${rate >= 0 ? '+' : '−'}${comma(Math.abs(rate), 1)}% pe lună, ținta e +${comma(lo, 1)}–${comma(hi, 1)}%.`;
  if (rate > hi + 0.5) return { level: 'act', title: 'Crești prea repede', body: `${said} Ce trece de ritm e mai ales grăsime: carbohidrații și grăsimile scad cu 5%.`, pct: -5, note: `${name}: ritm prea mare` };
  if (rate < lo - 0.25) return { level: 'act', title: 'Crești prea încet', body: `${said} Carbohidrații și grăsimile urcă cu 5%.`, pct: 5, note: `${name}: ritm prea mic` };
  return { level: 'good', title: 'Crești în ritm', body: `${said} Nu schimbi nimic.` };
}

const surplus = (plan: Plan): Gain | null => (plan.phase === 'maintain' && plan.gain && GAIN[plan.gain].month ? plan.gain : null);

/** The decision, after a look in the food log: when more was eaten than the target asked, a lower target is not the answer.
 *  `over`: by week, how far over the target the noted days were, %. */
export function review(plan: Plan, weeks: Week[], checkins: Record<string, CheckIn>, over: Record<string, number> = {}): Review {
  const r = judge(plan, weeks, checkins);
  if (r.pct == null || r.pct > 0) return r;
  const seen = weeks.slice(surplus(plan) ? -GAIN_WEEKS : -2).flatMap((w) => over[w.start] ?? []);
  const by = seen.reduce((a, b) => a + b, 0) / Math.max(1, seen.length);
  return by <= 5 ? r : { level: 'watch', title: 'Întâi ținta de acum', body: `În jurnal ai mâncat în medie cu ${comma(by, 0)}% peste țintă, deci nu ținta trebuie scăzută. Rămâne aceeași, iar peste o săptămână verific din nou.` };
}

function judge(plan: Plan, weeks: Week[], checkins: Record<string, CheckIn>): Review {
  const gain = surplus(plan);
  if (gain) return gainReview(gain, weeks);
  const wait: Review = {
    level: 'wait', title: 'Strângem date',
    body: 'Decizia vine din media săptămânii. Sunt necesare două săptămâni încheiate la rând, fiecare cu cel puțin 3 cântăriri.',
  };
  const a = weeks.at(-2), b = weeks.at(-1);
  if (!a || !b || !consecutive(a, b)) return wait;
  const lost = a.avg - b.avg;
  const changePct = (lost / a.avg) * 100;
  const diff = `Media a trecut de la ${a.avg.toFixed(1)} la ${b.avg.toFixed(1)} kg.`;

  if (plan.phase === 'maintain') {
    if (Math.abs(changePct) <= 0.5) return { level: 'good', title: 'Menținere stabilă', body: `${diff} Rămâi la aceleași cifre.` };
    return changePct > 0
      ? { level: 'act', title: 'Slăbești fără să vrei', body: `${diff} Crește puțin carbohidrații și grăsimile.`, pct: 5, note: 'Menținere: scădere nedorită' }
      : { level: 'act', title: 'Greutatea urcă', body: `${diff} Dacă nu e o fluctuație, o ajustare mică o oprește.`, pct: -5, note: 'Menținere: creștere nedorită' };
  }

  if (isBreakWeek(plan, b.start) || isBreakWeek(plan, a.start)) {
    return { level: 'wait', title: 'Pauză de dietă', body: `${diff} La mențineri nu se ajustează nimic. Reevaluăm după două săptămâni normale de deficit.` };
  }
  const target = (a.avg * plan.ratePct) / 100;
  const c = weeks.at(-3);
  // never change after a single week; the first one is mostly water, so "too fast" needs two in a row
  const fastBefore = !!c && consecutive(c, a) && ((c.avg - a.avg) / c.avg) * 100 > 1;
  if (changePct > 1 && !fastBefore) return { level: 'watch', title: 'O săptămână foarte rapidă', body: `${diff} Ai slăbit ${changePct.toFixed(2)}%, peste 1%. La început e mai ales apă; dacă se repetă săptămâna viitoare, adăugăm calorii.` };
  if (changePct > 1) return { level: 'act', title: 'Mergi prea repede', body: `${diff} Ai slăbit ${changePct.toFixed(2)}% într-o săptămână, peste limita de 1%.`, pct: 5, note: 'Ritm peste 1% pe săptămână' };
  if (lost >= target * 0.5) return { level: 'good', title: 'Pe drumul bun', body: `${diff} Ai pierdut ${lost.toFixed(2)} kg din ${target.toFixed(2)} kg propuse. Nu schimbi nimic.` };

  const twoInARow = !!c && consecutive(c, a) && c.avg - a.avg < target * 0.5;
  if (!twoInARow) return { level: 'watch', title: 'O săptămână mai lentă', body: `${diff} O singură săptămână sub 50% din țintă nu e platou. Rămâi la plan.` };

  const scores = [checkins[a.start]?.adherence, checkins[b.start]?.adherence].filter((x): x is number => x != null);
  const adherence = scores.length ? scores.reduce((x, y) => x + y, 0) / scores.length : null;
  if (adherence != null && adherence < 8) {
    return { level: 'watch', title: 'Întâi aderența', body: `${diff} Ai notat aderența cu ${adherence.toFixed(1)} din 10. Înainte să tai calorii, cântărește tot ce mănânci timp de două săptămâni.` };
  }
  const waistA = checkins[a.start]?.waist, waistB = checkins[b.start]?.waist;
  if (waistA != null && waistB != null && waistB < waistA) {
    return { level: 'watch', title: 'Talia scade', body: `${diff} Cântarul stă, dar talia a scăzut cu ${(waistA - waistB).toFixed(1)} cm. Mai așteptăm o săptămână.` };
  }
  const hipsA = checkins[a.start]?.hips, hipsB = checkins[b.start]?.hips;
  if (hipsA != null && hipsB != null && hipsB < hipsA) {
    return { level: 'watch', title: 'Șoldurile scad', body: `${diff} Cântarul stă, dar circumferința șoldurilor a scăzut cu ${(hipsA - hipsB).toFixed(1)} cm. Mai așteptăm o săptămână.` };
  }
  const why = falsePlateau(checkins[b.start]);
  if (why) return { level: 'watch', title: 'Poate fi un platou fals', body: `${diff} ${why} Mai așteptăm un check-in înainte să tăiem.` };
  return { level: 'act', title: 'Platou real', body: `${diff} Două verificări la rând sub 50% din țintă, fără o cauză de apă. Carbohidrații și grăsimile scad cu 5%, proteina rămâne. Ține și pașii la 8.000–10.000 pe zi.`, pct: -5, note: 'Platou' };
}

/** Guess and check (Muscle Ladder ch. 14): every kg lost a week is ~1100 kcal a day under maintenance. */
export const maintenanceFromData = (avgIntake: number, weeklyLossKg: number) => Math.round(avgIntake + weeklyLossKg * KCAL_PER_KG_WEEK);

/** Nobody lives on less than the resting metabolism, nor for weeks on 2.5 times it: past either, the food log is wrong,
 *  not the body, and the number must not move the plan. */
export const believable = (maintenance: number, bmr: number) => maintenance >= bmr && maintenance <= bmr * 2.5;

/** The point of a decimal becomes the Romanian comma; the one between thousands stays. */
export const commas = (text: string) => text.replace(/(\d)\.(?!\d{3}(?!\d))(?=\d)/g, '$1,');
