/* The menu that follows its day (2026-12-23). Since 2026-12-25 it waits to be asked for: the user found meals on every new
   day and wanted the days empty. A menu asked for keeps its dishes; only its amounts and hours follow the target, the
   training and what else was eaten. Turned on in the preferences, the app also makes the days ahead by itself and
   replaces the dishes of a day that changed (training moved, another shift, a food the user excluded), no others, so the
   food already bought stays the food on the plan. Pure; the meals come from mealplan.ts, the moment from
   screens/automenu.ts. */
import type { Light, Meal } from './mealplan.ts';
import { addDays, mondayOf } from './review.ts';

/** What a day's meals are made for. */
export interface Basis {
  kcal: number; p: number; c: number; f: number;
  times: string;
  /** The day's class, the meals around training and the ones at work: what decides which dishes suit it. */
  frame: string;
  /** The preferences the dishes were picked by. */
  prefs: string;
}

/** `note`: what the app last changed on the day by itself, and `at` when, for the day's card. `light`: the meals made
 *  smaller today because more was eaten than planned (mealplan.ts, `lighten`). */
export interface Made extends Basis { note?: 'grams' | 'dishes'; at?: string; light?: Light }

/** make: no meals yet. grams: same dishes, other amounts and hours. dishes: the ones that no longer suit are replaced.
 *  adopt: a day made before this feature, left as it is. */
export type Step = 'make' | 'grams' | 'dishes' | 'adopt';

const NEAR = 0.06;

/**
 * What a day needs, null when nothing. `list` undefined is a day never made; an empty list is one the user emptied, and
 * stays empty. `sameDishes`: today, and a menu the user asked for, where only the amounts and the hours move.
 */
export function mealStep(list: Meal[] | undefined, planned: number, made: Made | undefined, now: Basis, sameDishes = false): Step | null {
  if (!list) return 'make';
  if (!list.some((m) => !m.done && !m.snack)) return null;
  if (!made) {
    const whole = list.filter((m) => !m.snack).length >= now.times.split(' ').length;
    return whole && Math.abs(planned - now.kcal) > now.kcal * NEAR ? 'grams' : 'adopt';
  }
  if (made.prefs !== now.prefs) return 'dishes';
  if (made.frame !== now.frame) return sameDishes ? 'grams' : 'dishes';
  return made.times !== now.times || moved(made, now) ? 'grams' : null;
}

/** Under this, a target that moved is not worth another number on the kitchen scale. */
export const moved = (a: Basis, b: Basis) => Math.abs(a.kcal - b.kcal) >= 25 || Math.abs(a.p - b.p) >= 4 || Math.abs(a.c - b.c) >= 6 || Math.abs(a.f - b.f) >= 3;

/** The days the menu covers: the rest of this week and, from Friday, the whole next one, for the weekend's shopping. */
export function daysAhead(today: string, nextWeek = false): string[] {
  const monday = mondayOf(today);
  const last = addDays(monday, nextWeek || today >= addDays(monday, 4) ? 13 : 6);
  const days: string[] = [];
  for (let d = today; d <= last; d = addDays(d, 1)) days.push(d);
  return days;
}

/** The same day always starts from the same place, so making it twice gives the same menu. */
export const seedOn = (date: string) => (Math.floor(Date.parse(`${date}T12:00:00Z`) / 864e5) * 3) % 97;

export interface Shelf { plan: Record<string, Meal[]>; made: Record<string, Made>; shopTicks: Record<string, string[]> }

/**
 * Takes the meals the app chose off the days after `last`; the eaten ones and those picked by the user stay. A day left
 * with none is missing again, not emptied, so a menu turned on later makes it. True when something went.
 */
export function clearAfter(last: string, shelf: Pick<Shelf, 'plan' | 'made'>): boolean {
  let changed = false;
  for (const [d, list] of Object.entries(shelf.plan)) {
    const own = list.filter((m) => m.done || m.keep || m.snack);
    if (d <= last || own.length === list.length) continue;
    if (own.length) shelf.plan[d] = own; else delete shelf.plan[d];
    delete shelf.made[d];
    changed = true;
  }
  return changed;
}

/** Two weeks. */
const KEEP_DAYS = 14;

/**
 * A menu for every day would fill the phone's storage in time, and travel to the cloud on every save. An old day nobody ate
 * from goes; one that was eaten keeps its dishes without the cooking steps. The journal is not touched. True when something went.
 */
export function tidy(shelf: Shelf, today: string): boolean {
  const old = addDays(today, -KEEP_DAYS), monday = mondayOf(today);
  let changed = false;
  for (const [d, list] of Object.entries(shelf.plan)) {
    if (d >= old) continue;
    if (!list.some((m) => m.done)) { delete shelf.plan[d]; changed = true; continue; }
    for (const m of list) if (m.steps) { m.steps = ''; changed = true; }
  }
  for (const d of Object.keys(shelf.made)) if (d < today) { delete shelf.made[d]; changed = true; }
  for (const w of Object.keys(shelf.shopTicks)) if (w < monday) { delete shelf.shopTicks[w]; changed = true; }
  return changed;
}
