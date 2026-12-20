/* The plan's numbers (2026-12-20): the evidence review of December 2026 that the user brought in, with one rule kept
   from before, protein by lean mass (below). Calories come from a standard equation and the activity factor, the
   deficit from the weekly rate at ~7000 kcal per kg of mixed tissue, the rate itself is picked by the app between
   0.5 and 1% a week, and diet breaks are put in by the app (logic/auto.ts). Data corrects all of it (weekly.ts). */
export type Sex = 'm' | 'f';
export type Phase = 'cut' | 'maintain';

export interface Profile {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  /** Body fat, percent. */
  bf: number;
  /** 1.2 to 1.9. */
  activity: number;
  /** Resistance training, at least 2 hours a week. */
  lifts: boolean;
}

export interface Macros { kcal: number; p: number; c: number; f: number }

export interface Plan {
  phase: Phase;
  startDate: string;
  /** Percent of body weight lost per week; the app sets it (auto.ts). */
  ratePct: number;
  /** The rate the macros were last built at: when the app moves the rate, the calories follow. */
  macroRate?: number;
  /** Share of the non-protein calories that goes to carbs; the app sets it (autoCarbShare). */
  carbShare: number;
  maintenance: number;
  macros: Macros;
  /** Protein outside a deficit, used on break weeks. */
  proteinNoDeficit: number;
  /** Weeks of deficit, then weeks at maintenance. */
  breaks: { on: number; off: number } | null;
  /** Mondays of breaks the app added early, when the check-in showed the diet wearing the user down. */
  extraBreaks?: string[];
  /** A stop at maintenance the app chose (the floor was reached); the cut starts again on this day. */
  holdUntil?: string;
  /** The weight and body fat the plan started from, to follow the body fat as the weight drops. */
  origin?: { kg: number; bf: number };
  /** The day maintenance was last measured from the user's own data. */
  measured?: string;
  adjustments: Adjustment[];
}

export interface Adjustment { date: string; pct: number; note: string; from: number; to: number }

export interface DayTarget extends Macros {
  fiberMin: number;
  fiberMax: number;
  kind: 'normal' | 'break';
  label: string;
}

const round5 = (n: number) => Math.round(n / 5) * 5;

export const lbmKg = (p: Profile) => p.weightKg * (1 - p.bf / 100);

/** Mifflin-St Jeor, the standard resting equation. */
export function bmrMifflin(p: Profile): number {
  return Math.round(10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'm' ? 5 : -161));
}

export const predictedMaintenance = (p: Profile) => Math.round(bmrMifflin(p) * p.activity);

export const ACTIVITY: [number, string][] = [[1.2, 'Sedentar: birou, fără sport'], [1.375, 'Ușor: birou și puțin sport'], [1.55, 'Moderat: birou și antrenament serios'], [1.725, 'Foarte activ: antrenament și mers mult'], [1.9, 'Extrem: muncă fizică și sală']];
/** The nearest factor of the list, for an activity saved by an older version. */
export const nearestActivity = (v: number) => ACTIVITY.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a))[0];

/** ~7000 kcal per kg of mixed tissue lost, so a daily deficit of 1000 kcal per kg lost a week. */
export const KCAL_PER_KG_WEEK = 1000;

/** The review's ceiling: no more than 1% of the body weight a week. */
export const MAX_RATE = 1;

/** Fat under 20% of the calories: the low end of the usual 20–35% range. */
export const fatTooLow = (m: Macros) => m.kcal > 0 && (m.f * 9) / m.kcal < 0.2;

/** Fibre: 25–35 g a day (the review's support on a diet). */
export const FIBER = { fiberMin: 25, fiberMax: 35 };

/** Protein per kg of lean mass, by age, fed and in a deficit: the table of "Fat Loss Forever" (Norton & Baker,
 *  Table 1, ch. 8). The user kept this one rule from the book (2026-12-20); everything else here is the 2026 review. */
const PROTEIN: { upTo: number; fed: [number, number]; deficit: [number, number] }[] = [
  { upTo: 30, fed: [1.8, 2.0], deficit: [2.2, 2.4] },
  { upTo: 40, fed: [2.0, 2.3], deficit: [2.4, 2.8] },
  { upTo: 50, fed: [2.3, 2.6], deficit: [2.8, 3.1] },
  { upTo: 60, fed: [2.6, 2.9], deficit: [3.1, 3.5] },
  { upTo: 200, fed: [2.9, 3.2], deficit: [3.5, 3.8] },
];

export function proteinG(p: Profile, deficit: boolean): number {
  const row = PROTEIN.find((r) => p.age <= r.upTo) ?? PROTEIN[PROTEIN.length - 1]!;
  const [lo, hi] = deficit ? row.deficit : row.fed;
  return round5(((lo + hi) / 2) * lbmKg(p));
}

/** Splits what is left after protein. */
export function macrosFor(kcal: number, protein: number, carbShare: number): Macros {
  const rest = Math.max(0, kcal - protein * 4);
  return { kcal: Math.round(kcal), p: protein, c: round5((rest * carbShare) / 4), f: round5((rest * (1 - carbShare)) / 9) };
}

/** The split the app picks: 55% of the rest to carbs (food quality and training, the review: the ratio itself barely
 *  matters), less when fat would fall under 20% of the calories. */
export function autoCarbShare(kcal: number, protein: number): number {
  const rest = Math.max(1, kcal - protein * 4);
  const most = 1 - (0.2 * kcal) / rest;
  return Math.max(0.3, Math.min(0.55, Math.floor(most * 20) / 20));
}

/** Safety limit of this app. */
export const kcalFloor = (sex: Sex) => (sex === 'm' ? 1500 : 1200);

export interface CutSetup { weeklyKg: number; deficit: number; kcal: number; floored: boolean }

export function cutSetup(p: Profile, maintenance: number, ratePct: number): CutSetup {
  const weeklyKg = (p.weightKg * ratePct) / 100;
  const deficit = Math.round(weeklyKg * KCAL_PER_KG_WEEK);
  const wanted = maintenance - deficit;
  const kcal = Math.max(wanted, kcalFloor(p.sex));
  return { weeklyKg, deficit: maintenance - kcal, kcal, floored: kcal > wanted };
}

export function buildPlan(p: Profile, opts: {
  phase: Phase; startDate: string; ratePct: number; maintenance: number; breaks: Plan['breaks'];
  adjustments?: Adjustment[]; extraBreaks?: string[]; holdUntil?: string; origin?: Plan['origin']; measured?: string;
}): Plan {
  const deficit = opts.phase === 'cut';
  const kcal = deficit ? cutSetup(p, opts.maintenance, opts.ratePct).kcal : opts.maintenance;
  const protein = proteinG(p, deficit);
  const carbShare = autoCarbShare(kcal, protein);
  return {
    ...opts,
    macroRate: opts.ratePct,
    carbShare,
    macros: macrosFor(kcal, protein, carbShare),
    proteinNoDeficit: proteinG(p, false),
    origin: opts.origin ?? { kg: p.weightKg, bf: p.bf },
    adjustments: opts.adjustments ?? [],
  };
}

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

export const weekday = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
const mondayOfDate = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) - weekday(date) * 864e5).toISOString().slice(0, 10);

export function isBreakWeek(plan: Plan, date: string): boolean {
  if (plan.phase !== 'cut') return false;
  if (plan.extraBreaks?.includes(mondayOfDate(date))) return true;
  if (!plan.breaks) return false;
  const week = Math.floor(days(plan.startDate, date) / 7);
  const cycle = plan.breaks.on + plan.breaks.off;
  return week >= 0 && week % cycle >= plan.breaks.on;
}

export function targetFor(plan: Plan, date: string): DayTarget {
  if (isBreakWeek(plan, date)) {
    return { ...macrosFor(plan.maintenance, plan.proteinNoDeficit, plan.carbShare), ...FIBER, kind: 'break', label: 'Pauză de dietă · mențineri' };
  }
  return { ...plan.macros, ...FIBER, kind: 'normal', label: plan.phase === 'cut' ? 'Zi de deficit' : 'Menținere' };
}

/** Moves carbs and fat by a percentage; protein stays. */
export function shiftCarbsFat(m: Macros, pct: number): Macros {
  const c = round5(m.c * (1 + pct / 100));
  const f = Math.max(1, Math.round(m.f * (1 + pct / 100)));
  return { kcal: m.p * 4 + c * 4 + f * 9, p: m.p, c, f };
}
