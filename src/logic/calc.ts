/* The plan's numbers (2026-12-23): the engine of "The Muscle Ladder" (Nippard 2024, ch. 3 and 14), which the user
   asked NUTRIX to run on. Maintenance from Mifflin-St Jeor times the book's activity multipliers (Table 14.1, lifting
   included), then from the user's own data (guess and check, 500 kcal a day per lb a week); a cut 10 to 20% under
   maintenance (Table 14.2) at 0.5 to 1% a week; protein by Table 14.4, on the goal weight when body fat is high;
   fat 20 to 35% of the calories; fibre by the carbs (Table 14.6); refeed days instead of diet breaks (Table 14.3).
   The app picks the rate and the refeeds (logic/auto.ts) and data corrects all of it (weekly.ts). */
export type Sex = 'm' | 'f';
export type Phase = 'cut' | 'maintain';
export type RefeedCount = 0 | 1 | 2;
/** What a plan outside a deficit aims for (ch. 3, Table 14.2), chosen by hand in Plan; none = hold the weight. */
export type Gain = 'recomp' | 'lean' | 'bulk';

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
  /** A slow metabolism the user knows of: the low end of the book's multiplier range, then the scale decides. */
  slow?: boolean;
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
  /** Weeks of deficit, then weeks at maintenance. Plans of the Muscle Ladder engine have none: refeeds instead. */
  breaks: { on: number; off: number } | null;
  /** Refeed days a week in a cut (Table 14.3): 0, 1 (Sunday) or 2 (Saturday and Sunday); the app picks them. */
  refeeds?: RefeedCount;
  /** The refeed days the user chose in Plan; missing = the app decides. */
  refeedPick?: RefeedCount;
  /** Only outside a deficit. */
  gain?: Gain;
  /** The weight protein is counted on: the goal weight when body fat is high (Table 14.4). */
  proteinKg?: number;
  /** 'ladder': built by the Muscle Ladder engine. Older plans are rebuilt once (store.ts). */
  engine?: 'ladder';
  /** Mondays of breaks the app added early, when the check-in showed the diet wearing the user down. */
  extraBreaks?: string[];
  /** A stop at maintenance the app chose (the floor was reached); the cut starts again on this day. */
  holdUntil?: string;
  /** The weight and body fat the plan started from, to follow the body fat as the weight drops. */
  origin?: { kg: number; bf: number };
  /** The day maintenance was last measured from the user's own data. */
  measured?: string;
  /** Monday of the week in which the user took back what the app had changed: it changes nothing by itself until the next. */
  undone?: string;
  adjustments: Adjustment[];
}

export interface Adjustment { date: string; pct: number; note: string; from: number; to: number }

export interface DayTarget extends Macros {
  fiberMin: number;
  fiberMax: number;
  kind: 'normal' | 'break' | 'refeed';
  label: string;
}

const round5 = (n: number) => Math.round(n / 5) * 5;

export const lbmKg = (p: Profile) => p.weightKg * (1 - p.bf / 100);

/** Mifflin-St Jeor, the standard resting equation. */
export function bmrMifflin(p: Profile): number {
  return Math.round(10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'm' ? 5 : -161));
}

/** The low end of each range of Table 14.1, by the middle the list shows. */
const ACTIVITY_LOW: Record<string, number> = { '1.35': 1.2, '1.65': 1.5, '1.9': 1.8, '2.1': 2.0 };
export const activityFactor = (p: Profile) => (p.slow ? ACTIVITY_LOW[String(nearestActivity(p.activity))] ?? p.activity : p.activity);

export const predictedMaintenance = (p: Profile) => Math.round(bmrMifflin(p) * activityFactor(p));

/** Table 14.1: the multipliers already count the lifting, so a desk job with 3–5 sessions a week is "sedentary". */
export const ACTIVITY: [number, string][] = [
  [1.35, 'Sedentar: birou, puțină mișcare în afara sălii'],
  [1.65, 'Ușor activ: birou și mers zilnic (câine, pași)'],
  [1.9, 'Moderat activ: muncă în picioare, sport ocazional'],
  [2.1, 'Foarte activ: muncă fizică grea sau sport de echipă'],
];
/** The nearest factor of the list, for an activity saved by an older version. */
export const nearestActivity = (v: number) => ACTIVITY.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a))[0];

/** The book's rule of thumb: 500 kcal a day per lb a week, so 1100 kcal a day per kg a week. */
export const KCAL_PER_KG_WEEK = 1100;

/** Ch. 3: lose 0.5 to 1% of the body weight a week, no faster. */
export const MAX_RATE = 1;

/** Table 14.2: a cut sits 10 to 20% under maintenance. */
export const CUT_DEFICIT = { min: 0.1, max: 0.2 };

/** Table 14.2: the middle of each surplus and the weight it should add, % of body weight a month. */
export const GAIN: Record<Gain, { name: string; surplus: number; month: [number, number] | null }> = {
  recomp: { name: 'Recompoziție', surplus: 0, month: null },
  lean: { name: 'Masă curată', surplus: 0.075, month: [0.5, 1] },
  bulk: { name: 'Masă standard', surplus: 0.15, month: [1, 1.5] },
};
export const isGain = (v: unknown): v is Gain => v === 'recomp' || v === 'lean' || v === 'bulk';
export const surplusOf = (plan: Pick<Plan, 'gain'>) => (plan.gain ? GAIN[plan.gain].surplus : 0);
export const planName = (plan: Pick<Plan, 'phase' | 'gain'>) => (plan.phase === 'cut' ? 'Slăbire' : plan.gain ? GAIN[plan.gain].name : 'Menținere');
/** Weeks in a month, to turn the monthly rates of the book into weekly ones. */
export const WEEKS_A_MONTH = 365.25 / 12 / 7;
/** The weight the plan expects to move in a week, % of body weight: negative in a cut, positive in a surplus. */
export function weeklyPct(plan: Pick<Plan, 'phase' | 'gain' | 'ratePct'>): number {
  if (plan.phase === 'cut') return -plan.ratePct;
  const month = plan.gain ? GAIN[plan.gain].month : null;
  return month ? (month[0] + month[1]) / 2 / WEEKS_A_MONTH : 0;
}

/** Fat: 20 to 35% of the calories (ch. 14). */
export const FAT_SHARE = { min: 0.2, max: 0.35 };
export const fatTooLow = (m: Macros) => m.kcal > 0 && (m.f * 9) / m.kcal < FAT_SHARE.min;

/** Table 14.6: fibre follows the carbs. */
const FIBER_BY_CARBS: [number, number, number][] = [[100, 20, 20], [200, 20, 30], [300, 30, 40], [400, 40, 50], [500, 50, 60], [Infinity, 60, 70]];
export function fiberFor(carbs: number): { fiberMin: number; fiberMax: number } {
  const row = FIBER_BY_CARBS.find(([upTo]) => carbs < upTo) ?? FIBER_BY_CARBS[FIBER_BY_CARBS.length - 1]!;
  return { fiberMin: row[1], fiberMax: row[2] };
}

/** Table 14.4, g per kg: a cut 1.8–2.7, maintenance, recomp or bulk 1.6–2.2. The middle is plenty for most people. */
export const PROTEIN_G_KG = { deficit: 2.2, fed: 1.9 };

/** Body fat at which the book counts protein on the goal weight instead of the scale. */
export const highFat = (p: Profile) => p.bf >= (p.sex === 'm' ? 25 : 32);

/** The weight protein is counted on: the goal weight with high body fat, or, without a goal, the weight at 15% (men) or
 *  25% (women) body fat on the same lean mass; the scale otherwise. */
export function proteinKgFor(p: Profile, goalKg?: number | null): number {
  if (!highFat(p)) return p.weightKg;
  const atTarget = lbmKg(p) / (1 - (p.sex === 'm' ? 0.15 : 0.25));
  const goal = goalKg && goalKg > 0 && goalKg < p.weightKg ? goalKg : atTarget;
  return Math.round(Math.min(p.weightKg, Math.max(goal, lbmKg(p))) * 10) / 10;
}

export function proteinG(p: Profile, deficit: boolean, goalKg?: number | null): number {
  return round5((deficit ? PROTEIN_G_KG.deficit : PROTEIN_G_KG.fed) * proteinKgFor(p, goalKg));
}

/** Splits what is left after protein. */
export function macrosFor(kcal: number, protein: number, carbShare: number): Macros {
  const rest = Math.max(0, kcal - protein * 4);
  return { kcal: Math.round(kcal), p: protein, c: round5((rest * carbShare) / 4), f: round5((rest * (1 - carbShare)) / 9) };
}

/** The split the app picks: 55% of what is left after protein to carbs (the user prefers carbs to fat), kept so fat
 *  stays between 20 and 35% of the calories. */
export function autoCarbShare(kcal: number, protein: number): number {
  const rest = Math.max(1, kcal - protein * 4);
  const most = 1 - (FAT_SHARE.min * kcal) / rest;
  const least = 1 - (FAT_SHARE.max * kcal) / rest;
  return Math.max(0, Math.max(Math.ceil(least * 20) / 20, Math.min(0.55, Math.floor(most * 20) / 20)));
}

/** Safety limit of this app. */
export const kcalFloor = (sex: Sex) => (sex === 'm' ? 1500 : 1200);

export interface CutSetup { weeklyKg: number; deficit: number; kcal: number; floored: boolean; capped: boolean }

/** The deficit the rate asks for, held between 10 and 20% of maintenance (Table 14.2), never under the floor. */
export function cutSetup(p: Profile, maintenance: number, ratePct: number): CutSetup {
  const asked = (p.weightKg * ratePct / 100) * KCAL_PER_KG_WEEK;
  const held = Math.min(maintenance * CUT_DEFICIT.max, Math.max(maintenance * CUT_DEFICIT.min, asked));
  const wanted = Math.round(maintenance - held);
  const kcal = Math.max(wanted, kcalFloor(p.sex));
  const deficit = maintenance - kcal;
  return { weeklyKg: deficit / KCAL_PER_KG_WEEK, deficit, kcal, floored: kcal > wanted, capped: asked > held + 1 };
}

export function buildPlan(p: Profile, opts: {
  phase: Phase; startDate: string; ratePct: number; maintenance: number; breaks: Plan['breaks'];
  adjustments?: Adjustment[]; extraBreaks?: string[]; holdUntil?: string; origin?: Plan['origin']; measured?: string;
  refeeds?: RefeedCount; refeedPick?: RefeedCount; gain?: Gain; goalKg?: number | null;
}): Plan {
  const { goalKg, gain, ...rest } = opts;
  const deficit = opts.phase === 'cut';
  const aim = deficit || !gain ? {} : { gain };
  const kcal = deficit ? cutSetup(p, opts.maintenance, opts.ratePct).kcal : Math.round(opts.maintenance * (1 + surplusOf(aim)));
  const protein = proteinG(p, deficit, goalKg);
  const carbShare = autoCarbShare(kcal, protein);
  return {
    ...rest,
    ...aim,
    engine: 'ladder',
    refeeds: deficit ? opts.refeedPick ?? opts.refeeds ?? 0 : 0,
    proteinKg: proteinKgFor(p, goalKg),
    macroRate: opts.ratePct,
    carbShare,
    macros: macrosFor(kcal, protein, carbShare),
    proteinNoDeficit: proteinG(p, false, goalKg),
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

/** The refeed weekdays (0 = Monday): Sunday alone, or Saturday and Sunday, as in Table 14.3. */
export const refeedDays = (n: RefeedCount): number[] => (n === 2 ? [5, 6] : n === 1 ? [6] : []);

/** Table 14.3: the week's average stays the same; one refeed sits ~10% over maintenance, two sit at maintenance, the
 *  other days pay for them. Only carbs move. The other days never go under the floor: the refeed shrinks instead. */
export function refeedKcal(avg: number, maintenance: number, n: RefeedCount, floor: number): { on: number; off: number } {
  if (n === 0 || avg >= maintenance) return { on: avg, off: avg };
  const others = 7 - n;
  let on = n === 1 ? maintenance * 1.1 : maintenance;
  let off = (7 * avg - n * on) / others;
  if (off < floor) { off = Math.min(avg, floor); on = (7 * avg - others * off) / n; }
  return { on: Math.round(on), off: Math.round(off) };
}

export function targetFor(plan: Plan, date: string, floor = 1500): DayTarget {
  if (isBreakWeek(plan, date)) {
    const m = macrosFor(plan.maintenance, plan.proteinNoDeficit, plan.carbShare);
    return { ...m, ...fiberFor(m.c), kind: 'break', label: 'Pauză de dietă, la menținere' };
  }
  const n = plan.phase === 'cut' ? plan.refeeds ?? 0 : 0;
  if (n > 0) {
    const r = refeedKcal(plan.macros.kcal, plan.maintenance, n, floor);
    const on = refeedDays(n).includes(weekday(date));
    const kcal = on ? r.on : r.off;
    const c = Math.max(0, Math.round((kcal - plan.macros.p * 4 - plan.macros.f * 9) / 4));
    const m = { kcal: plan.macros.p * 4 + c * 4 + plan.macros.f * 9, p: plan.macros.p, c, f: plan.macros.f };
    return on ? { ...m, ...fiberFor(c), kind: 'refeed', label: 'Zi de refeed' } : { ...m, ...fiberFor(c), kind: 'normal', label: 'Zi de deficit' };
  }
  return { ...plan.macros, ...fiberFor(plan.macros.c), kind: 'normal', label: plan.phase === 'cut' ? 'Zi de deficit' : planName(plan) };
}

/** Moves carbs and fat by a percentage; protein stays. The step is taken from the calories themselves: what the rounded
 *  grams add up to can be 30 kcal away, as much as the step. */
export function shiftCarbsFat(m: Macros, pct: number): Macros {
  const by = 1 + pct / 100;
  return { kcal: Math.round(m.p * 4 + Math.max(0, m.kcal - m.p * 4) * by), p: m.p, c: round5(m.c * by), f: Math.max(1, Math.round(m.f * by)) };
}

/** The steps taken since `since`, put back on a target worked out anew. One that would now cross the floor is left out. */
export const stepped = (m: Macros, steps: Adjustment[], since: string, floor: number): Macros => steps.filter((a) => a.date >= since).reduce((now, a) => {
  const next = shiftCarbsFat(now, a.pct);
  return a.pct < 0 && next.kcal < floor ? now : next;
}, m);
