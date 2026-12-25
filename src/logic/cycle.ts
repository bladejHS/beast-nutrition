/* The week as the app sees it: the real training rated day by day, and the carbs of the protected plan shared
   out accordingly. Pure, so the rules about history can be tested. Past days never move. */
import { fiberFor, type DayTarget, type Plan, type Sex } from './calc.ts';
import { dayTarget, weekFuel, type Factors, type Frozen, type FuelDay } from './carbs.ts';
import { addDays, mondayOf } from './review.ts';
import type { Snap } from './store.ts';
import { dayPlan, type DayPlan, type Demand, type Rules, type Training } from './training.ts';

export interface CycleIn {
  plan: Plan; sex: Sex; cycling: boolean; factors: Factors; rules: Partial<Rules>;
  overrides: Record<string, Demand>; snap: Record<string, Snap>; today: string; training: Training;
  /** Sessions the user cancelled, by date. */
  cancelled?: Record<string, string[]>;
  /** Only the user's own classes count; a day without one stays neutral. */
  manual?: boolean;
  /** In manual mode, the class the user gave each weekday (Monday first); a dated override still wins. */
  pattern?: (Demand | null)[];
  /** An easy day before a HIGH day gets a moderate share. On unless turned off. */
  prefuel?: boolean;
}

/** The class of one day, by the rules in force. */
export function rateDay(x: CycleIn, d: string, weekdayIdx: number): DayPlan {
  const picked = x.manual ? x.pattern?.[weekdayIdx] ?? null : null;
  const own = x.overrides[d] ?? picked ?? undefined;
  const p = dayPlan(x.training, d, x.today, weekdayIdx, own ?? (x.manual ? 'moderate' : undefined), x.rules, x.cancelled?.[d]);
  if (!x.manual || x.overrides[d]) return p;
  return { ...p, rating: { ...p.rating, reason: picked ? 'Ales de tine în săptămâna-tip.' : 'Mod manual: zi neclasificată, rămâne pe MODERATE.' } };
}

/** Monday 0 … Sunday 6. */
const weekdayOf = (d: string) => (new Date(`${d}T12:00:00`).getDay() + 6) % 7;

export function plansFor(x: CycleIn, monday: string): Record<string, DayPlan> {
  const out: Record<string, DayPlan> = {};
  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i);
    out[d] = rateDay(x, d, i);
  }
  return out;
}

/** The saved target of a finished day. One saved later, because the app was not opened on that day, is worked out again
 *  when the training log arrives and says it was another kind of day. */
function savedDay(x: CycleIn, p: DayPlan, d: string): Snap | undefined {
  const s = x.snap[d];
  return s?.late && p.known && s.demand !== p.rating.demand ? undefined : s;
}

export function cycleWeek(x: CycleIn, monday: string): { days: FuelDay[]; plans: Record<string, DayPlan> } {
  const plans = plansFor(x, monday);
  const planOf = (d: string) => plans[d] ?? rateDay(x, d, weekdayOf(d));
  const locked: Record<string, Frozen> = {};
  /** The week as it stood on a day: that day and the ones before it as they were, the ones after it as planned. */
  const week = (on: string) => {
    const demand = (d: string): Demand => {
      const p = planOf(d);
      if (d > on) return p.basis === 'manual' ? p.rating.demand : p.plannedRating.demand;
      return (d < x.today && savedDay(x, p, d)?.demand) || p.rating.demand;
    };
    return weekFuel(x.plan, monday, demand, x.factors, x.sex, locked, (d) => x.prefuel !== false && demand(addDays(d, 1)) === 'high');
  };
  // A day without a saved target gets the one it would have shown, worked out in the order the days came. Until
  // 2026-12-25 it took the plan's average under the name of its class: a Recovery day with more carbs than a Medium one.
  // The days before the plan began are not its to pay back.
  for (const d of Object.keys(plans).filter((k) => k < x.today)) {
    const s = savedDay(x, planOf(d), d);
    const t = s ? null : week(d).find((y) => y.date === d);
    if (s) locked[d] = { c: s.c, base: s.b ?? s.c, p: s.p, f: s.f };
    else if (t) locked[d] = { c: t.c, base: d < x.plan.startDate ? t.c : t.planC, p: t.p, f: t.f };
  }
  return { plans, days: week(x.today) };
}

/** The target of one day: a frozen day stays as it was, whatever changed since. */
export function targetOn(x: CycleIn, date: string): DayTarget {
  const snap = x.snap[date];
  if (date < x.today && snap) return { ...dayTarget(x.plan, date, x.sex), c: snap.c, kcal: snap.kcal, p: snap.p, f: snap.f, ...fiberFor(snap.c) };
  if (!x.cycling) return dayTarget(x.plan, date, x.sex);
  return cycleWeek(x, mondayOf(date)).days.find((d) => d.date === date)!;
}

/** How far back a day can still get its target when the app was not opened for a while. */
const WEEKS_BACK = 4;

/** Snapshots of today and of any day of this plan still missing one, plus the signature of the days ahead. */
export function freeze(x: CycleIn): { snaps: Record<string, Snap>; sig: string } {
  const monday = mondayOf(x.today);
  const snaps: Record<string, Snap> = {};
  const save = (days: FuelDay[], plans: Record<string, DayPlan>) => {
    for (const d of days) {
      const p = plans[d.date], late = d.date < x.today;
      if (!p || d.date > x.today || d.date < x.plan.startDate || (late && savedDay(x, p, d.date))) continue;
      snaps[d.date] = { c: d.c, kcal: d.kcal, p: d.p, f: d.f, b: d.planC, demand: p.rating.demand, planned: p.plannedRating.demand, load: p.rating.load, reason: p.rating.reason, ...(late ? { late: true } : {}) };
    }
  };
  for (let k = WEEKS_BACK; k > 0; k--) {
    const start = addDays(monday, -7 * k), end = addDays(start, 6);
    if (end < x.plan.startDate) continue;
    const plans = plansFor(x, start);
    if (Object.entries(plans).some(([d, p]) => d >= x.plan.startDate && !savedDay(x, p, d))) save(cycleWeek(x, start).days, plans);
  }
  const { days, plans } = cycleWeek(x, monday);
  save(days, plans);
  return { snaps, sig: days.filter((d) => d.date >= x.today).map((d) => `${d.date}:${d.demand}`).join('|') };
}

/**
 * Days saved before 2026-12-26 with the plan's average, whatever their class. Each takes its class's share of the carbs
 * its own plan gave it, once. Nothing is paid back for it (no `b`): the days left of the week keep the targets they
 * already show.
 */
export function mendAverages(x: CycleIn): Record<string, Snap> {
  const out: Record<string, Snap> = {};
  for (const d of Object.keys(x.snap).sort()) {
    const s = x.snap[d];
    if (!s || d >= x.today || s.late || s.b == null || s.c !== s.b) continue;
    const p = rateDay(x, d, weekdayOf(d)), demand = p.known ? p.rating.demand : s.demand;
    const { [d]: _, ...others } = { ...x.snap, ...out };
    const t = cycleWeek({ ...x, snap: others, overrides: { ...x.overrides, [d]: demand } }, mondayOf(d)).days.find((y) => y.date === d);
    const average = dayTarget(x.plan, d, x.sex).c;
    if (!t || !(average > 0) || t.c === average) continue;
    const { b: __, ...rest } = s, c = Math.round((s.b * t.c) / average);
    out[d] = { ...rest, c, kcal: s.p * 4 + c * 4 + s.f * 9, demand, ...(p.known ? { load: p.rating.load, reason: p.rating.reason } : {}), late: true };
  }
  return out;
}
