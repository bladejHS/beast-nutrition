/* Carb cycling: moves carbohydrates between the days of one week, by the kind of training day (RP ch. 10, table 10.2).
   Calories, protein and fat come from calc.ts untouched; only the carbs change day to day, and the
   week's total carbs and calories stay equal to the plan, as long as no day has to leave its band. */
import { targetFor, type DayTarget, type Macros, type Plan, type Sex } from './calc.ts';
import { addDays } from './review.ts';
import type { Demand } from './training.ts';

export type Factors = Record<Demand, number>;
/**
 * How far the days move from the week's average. Renaissance Diet 2.0, ch. 10, table 10.2 (recommended starting carbs):
 * non-training day 0.5 g/lb, light 1.0, moderate 1.5, hard 2.0 — that is 1 : 2 : 3 : 4. Relative to a moderate day:
 * rest ⅓, light ⅔, moderate 1, hard 1⅓. Protein stays the same every day; the week's carbs and calories stay those of
 * the plan, so the cycling never adds or removes food.
 */
export const DEFAULT_FACTORS: Factors = { high: 1.33, moderate: 1, low: 0.67, rest: 0.33 };
/** Earlier defaults: saved settings still equal to one of them move to the books' spread. */
export const OLD_FACTORS: Factors = { high: 1.25, moderate: 1, low: 0.85, rest: 0.75 };
export const PAST_FACTORS: Factors[] = [OLD_FACTORS, { high: 1.3, moderate: 1, low: 0.8, rest: 0.65 }];

/**
 * The factor of an easy day (LOW or RECOVERY) before a HIGH day: halfway to MODERATE, not all the way.
 * Until 2026-11-14 it took the full MODERATE factor; with Inner Beast's week every LOW day sits before a HIGH day
 * (Wednesday before Thursday, Sunday before Monday), so MODERATE, LOW and RECOVERY all came out the same and the
 * cycling showed only two levels (the user noticed). Halfway still fills the tank before the hard day.
 */
export const prefuelFactor = (factors: Factors, d: Demand): number =>
  factors[d] < factors.moderate ? (factors[d] + factors.moderate) / 2 : factors[d];

/** `planC`: the carbs the plan gave that day, when it was decided. `prefuel`: an easy day lifted because a hard one follows. */
export interface FuelDay extends DayTarget { date: string; demand: Demand; shift: number; planC: number; fixed: boolean; prefuel: boolean }

/** A finished day: what it got, and what the plan in force then would have given it. */
export interface Frozen { c: number; base: number; p?: number; f?: number }

const MIN_CARBS = 50;
/** The most of the calories fat may take on a planned day (see dayTarget). */
export const FAT_MAX_SHARE = 0.25;

/** Carbs that make the macros add up to the calories: calc.ts rounds each macro to 5 g, which alone can miss by 30 kcal a day. */
export const exactCarbs = (m: Macros) => Math.max(0, Math.round((m.kcal - m.p * 4 - m.f * 9) / 4));

/** Pyramid p. 105: 14 g per 1000 kcal, at most 20% of the day's carbohydrate. */
const fibre = (kcal: number, c: number) => { const fiberMin = Math.round((kcal / 1000) * 14); return { fiberMin, fiberMax: Math.max(fiberMin, Math.round(c * 0.2)) }; };

/** One day of the plan, with macros that add up exactly. Only the carbs move, by a few grams; protein and fat stay. */
export function dayTarget(plan: Plan, date: string): DayTarget {
  const t0 = targetFor(plan, date);
  // Fat at most 25% of the calories (Pyramid p. 91: 15–25% in a deficit), never under the books' minimum of 0.5 g/kg
  // (Pyramid p. 92); only the fat-to-carb share moves, calories stay.
  const cap = Math.max(plan.fatMin ?? 0, Math.floor((t0.kcal * FAT_MAX_SHARE) / 9 / 5) * 5);
  const t = t0.f > cap ? { ...t0, f: cap } : t0;
  const c = exactCarbs(t);
  const kcal = t.p * 4 + c * 4 + t.f * 9;
  return { ...t, c, kcal, ...fibre(kcal, c) };
}

/** How far a day's carbs may move from the plan, as multiples of it: the factors, plus a margin for evening out the week. */
export function dayBand(factors: Factors): { lo: number; hi: number } {
  const v = Object.values(factors);
  return { lo: Math.min(...v) * 0.85, hi: Math.max(...v) * 1.15 };
}

/** Shares `pool` by weight inside each day's limits. What fits nowhere stays unplaced, it never lands on one day. */
function share(pool: number, ids: number[], weight: (i: number) => number, lo: (i: number) => number, hi: (i: number) => number): Map<number, number> {
  const out = new Map<number, number>();
  let left = pool;
  let todo = [...ids];
  while (todo.length) {
    const total = todo.reduce((s, i) => s + weight(i), 0) || 1;
    const value = (i: number) => (left * weight(i)) / total;
    const stuck = todo.filter((i) => value(i) < lo(i) || value(i) > hi(i));
    if (!stuck.length) {
      for (const i of todo) out.set(i, value(i));
      break;
    }
    for (const i of stuck) out.set(i, value(i) < lo(i) ? lo(i) : hi(i));
    left -= stuck.reduce((s, i) => s + out.get(i)!, 0);
    todo = todo.filter((i) => !stuck.includes(i));
  }
  let rest = pool - [...out.values()].reduce((a, b) => a + b, 0);
  for (const i of ids) {
    const room = rest > 0 ? hi(i) - out.get(i)! : lo(i) - out.get(i)!;
    const move = rest > 0 ? Math.min(rest, room) : Math.max(rest, room);
    out.set(i, out.get(i)! + move);
    rest -= move;
  }
  return out;
}

/**
 * `locked` holds the days already over, which are never rewritten. Only what they moved away from their plan is
 * made up for by the days left: a plan edited mid-week changes those days, it is not paid back by the last one.
 */
export function weekFuel(plan: Plan, monday: string, demand: (date: string) => Demand, factors: Factors, sex: Sex, locked: Record<string, Frozen> = {}, prefuel: (date: string) => boolean = () => false): FuelDay[] {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const base = dates.map((d) => dayTarget(plan, d));
  const open = dates.map((d, i) => (locked[d] ? -1 : i)).filter((i) => i >= 0);
  const moved = dates.reduce((s, d) => s + (locked[d] ? locked[d].c - locked[d].base : 0), 0);
  const pool = open.reduce((s, i) => s + base[i]!.c, 0) - moved;
  const band = dayBand(factors);
  const lo = (i: number) => Math.max(MIN_CARBS, Math.ceil(((plan.floor ?? 0) - base[i]!.p * 4 - base[i]!.f * 9) / 4), Math.min(base[i]!.c, base[i]!.c * band.lo));
  const hi = (i: number) => Math.max(lo(i), base[i]!.c, base[i]!.c * band.hi);
  // The day before a hard session is not the place for the fewest carbs: an easy day then moves halfway to moderate.
  const lifted = (d: string) => (demand(d) === 'low' || demand(d) === 'rest') && prefuel(d);
  const factor = (d: string) => (lifted(d) ? prefuelFactor(factors, demand(d)) : factors[demand(d)]);
  const carbs = share(pool, open, (i) => base[i]!.c * factor(dates[i]!), lo, hi);
  open.forEach((i) => carbs.set(i, Math.round(carbs.get(i)!)));
  // Rounding only: whole grams up to the total, on days that still have room.
  const sum = (f: (i: number) => number) => open.reduce((s, i) => s + f(i), 0);
  let diff = Math.min(Math.max(Math.round(pool), Math.ceil(sum(lo))), Math.floor(sum(hi))) - sum((i) => carbs.get(i)!);
  const order = [...open].sort((a, b) => carbs.get(b)! - carbs.get(a)!);
  for (let n = 0; diff !== 0 && n < order.length * 6; n++) {
    const i = order[n % order.length]!;
    const next = carbs.get(i)! + Math.sign(diff);
    if (next < lo(i) || next > hi(i)) continue;
    carbs.set(i, next);
    diff -= Math.sign(diff);
  }
  return dates.map((date, i) => {
    const t = base[i]!;
    const l = locked[date];
    if (l) {
      const p = l.p ?? t.p, f = l.f ?? t.f;
      const kcal = p * 4 + l.c * 4 + f * 9;
      return { ...t, ...fibre(kcal, l.c), date, demand: demand(date), c: l.c, p, f, kcal, shift: l.c - l.base, planC: l.base, fixed: true, prefuel: false };
    }
    const c = carbs.get(i)!;
    const kcal = t.p * 4 + c * 4 + t.f * 9;
    return { ...t, ...fibre(kcal, c), date, demand: demand(date), c, kcal, shift: c - t.c, planC: t.c, fixed: false, prefuel: lifted(date) };
  });
}

/** Weekly totals of the distribution against the plan in force on each day. */
export function reconcile(plan: Plan, days: FuelDay[]) {
  const base = days.map((d) => dayTarget(plan, d.date));
  return {
    kcalPlan: days.reduce((s, d) => s + d.p * 4 + d.planC * 4 + d.f * 9, 0), kcalFuel: days.reduce((s, d) => s + d.kcal, 0),
    carbsPlan: days.reduce((s, d) => s + d.planC, 0), carbsFuel: days.reduce((s, d) => s + d.c, 0),
    proteinSame: days.every((d, i) => d.fixed || d.p === base[i]!.p), fatSame: days.every((d, i) => d.fixed || d.f === base[i]!.f),
  };
}

/** RP ch. 10, table 10.8: share of the day's carbohydrate for the pre-workout, post-workout and bedtime meals; the rest
 *  is spread over the other meals. */
const RP_CARBS: Record<number, { pre: number; post: number; bed: number }> = {
  3: { pre: 0.3, post: 0.4, bed: 0.3 },
  4: { pre: 0.25, post: 0.35, bed: 0.25 },
  5: { pre: 0.2, post: 0.3, bed: 0.2 },
  6: { pre: 0.18, post: 0.25, bed: 0.18 },
};

/** Puts the named shares on their meals (adding up when two land on the same meal) and spreads what is left evenly. */
function placeShares(meals: number, fixed: [number, number][]): number[] {
  const out = Array.from({ length: meals }, () => 0);
  const used = new Set<number>();
  for (const [i, v] of fixed) if (i >= 0 && i < meals) { out[i]! += v; used.add(i); }
  const rest = Math.max(0, 1 - out.reduce((a, b) => a + b, 0));
  const free = out.map((_, i) => i).filter((i) => !used.has(i));
  const into = free.length ? free : out.map((_, i) => i);
  for (const i of into) out[i]! += rest / into.length;
  const total = out.reduce((a, b) => a + b, 0) || 1;
  return out.map((x) => x / total);
}

/**
 * Carbohydrate per meal (RP ch. 10, table 10.8): on a training day most of it goes before and after training and at
 * bedtime — with 4 meals 25% before, 35% after, 25% at bedtime, 15% for the other meal. `trainingMeal` is the meal before
 * training. A day without training spreads it evenly (table 10.10).
 */
export function mealCarbShares(meals: number, trainingMeal: number | null, demand: Demand): number[] {
  if (trainingMeal == null || demand === 'rest' || meals < 2) return Array.from({ length: meals }, () => 1 / meals);
  const r = RP_CARBS[Math.min(6, Math.max(3, meals))]!;
  return placeShares(meals, [[trainingMeal, r.pre], [trainingMeal + 1, r.post], [meals - 1, r.bed]]);
}

/**
 * Fat per meal (RP ch. 10, table 10.11): the meal before training 10% of the day's fat (20% if it is 2–4 h before), the
 * meal after 10%, the rest evenly over the other meals; a day without training spreads it evenly.
 */
export function mealFatShares(meals: number, trainingMeal: number | null, demand: Demand): number[] {
  if (trainingMeal == null || demand === 'rest' || meals < 2) return Array.from({ length: meals }, () => 1 / meals);
  return placeShares(meals, [[trainingMeal, 0.1], [trainingMeal + 1, 0.1]]);
}
