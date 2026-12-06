/* The plan's maths, from the books the user gave on 2026-12-06 (Desktop\apex nutrix), and nothing else:
   - Pyramid = The Muscle & Strength Pyramid: Nutrition, 2nd ed. (Helms, Valdez, Morgan), Spanish edition, pages as printed.
   - RP = The Renaissance Diet 2.0 (Israetel, Case, Hoffmann), chapters as printed.
   The user's rule (2026-12-06): no rule of the app or of the user stays unless a book gives it; the only exception is
   the user's own limit of 4 meals a day. */
export type Sex = 'm' | 'f';
export type Phase = 'cut' | 'maintain' | 'reverse';
export type Pace = 'c' | 'm' | 'a';

export interface Profile {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  /** Body fat, percent. */
  bf: number;
  /** Activity factor, 1.3 to 2.2 (Pyramid p. 53). */
  activity: number;
  /** Resistance training, at least 2 hours a week. */
  lifts: boolean;
}

export interface Macros { kcal: number; p: number; c: number; f: number }

export interface Plan {
  phase: Phase;
  startDate: string;
  /** Percent of body weight lost per week. */
  ratePct: number;
  /** Share of the non-protein calories that goes to carbs; set by buildPlan from the books' fat rule (fatShare). */
  carbShare: number;
  maintenance: number;
  macros: Macros;
  /** Protein outside a deficit, used on break weeks and high days. */
  proteinNoDeficit: number;
  /** 0 = Monday. */
  highDays: number[];
  /** Weeks of deficit, then weeks at maintenance. */
  breaks: { on: number; off: number } | null;
  pace: Pace;
  adjustments: Adjustment[];
  /** The lowest day the books allow: protein + minimum fat + minimum carbohydrate (Pyramid p. 92), kcal. */
  floor?: number;
  /** Minimum fat, g a day (Pyramid p. 92: 0.5 g/kg). */
  fatMin?: number;
  /** Which rules built it: BOOKS_SRC for the 2026-12-06 books. Older saves are rebuilt once on load. */
  src?: string;
}

export interface Adjustment { date: string; pct: number; note: string; from: number; to: number }

export interface DayTarget extends Macros {
  fiberMin: number;
  fiberMax: number;
  kind: 'normal' | 'low' | 'high' | 'break';
  label: string;
}

const round5 = (n: number) => Math.round(n / 5) * 5;

export const lbmKg = (p: Profile) => p.weightKg * (1 - p.bf / 100);

/** Pyramid p. 51: body weight in kg × 22 is the base before activity ("multiplicador basal"). */
export const basalKcal = (p: Profile) => Math.round(p.weightKg * 22);

/** Pyramid p. 53: base × activity factor. A starting point only; the measured maintenance replaces it (p. 49–51, RP ch. 11). */
export const predictedMaintenance = (p: Profile) => Math.round(basalKcal(p) * p.activity);

/** RP ch. 10, table 10.1: maintenance by body weight (lb, upper bound of the row) for a non-training, light, moderate
 *  and hard day. The table stops at 300 lb; heavier bodies use its last row (the measured maintenance replaces it). */
const RP_TABLE: [number, number, number, number, number][] = [
  [115, 1300, 1500, 1700, 1900], [130, 1500, 1700, 1900, 2100], [145, 1700, 1900, 2100, 2300], [160, 1800, 2000, 2250, 2450],
  [175, 1900, 2100, 2400, 2600], [190, 1950, 2200, 2500, 2750], [210, 2000, 2300, 2600, 2900], [230, 2150, 2500, 2800, 3100],
  [250, 2300, 2700, 3000, 3300], [275, 2500, 2900, 3250, 3600], [300, 2700, 3100, 3500, 3900],
];
export type DayKind = 'rest' | 'low' | 'moderate' | 'high';
const KIND_COL: Record<DayKind, number> = { rest: 1, low: 2, moderate: 3, high: 4 };
/** One day's maintenance from RP table 10.1 (rest = non-training, low = light, moderate, high = hard). */
export function rpDayMaintenance(kg: number, kind: DayKind): number {
  const lb = kg * 2.2046;
  const row = RP_TABLE.find((r) => lb <= r[0]) ?? RP_TABLE[RP_TABLE.length - 1]!;
  return row[KIND_COL[kind]]!;
}
/** The week's average maintenance from RP table 10.1 and the kind of each of its 7 days. */
export const rpMaintenance = (kg: number, week: DayKind[]) => Math.round(week.reduce((a, k) => a + rpDayMaintenance(kg, k), 0) / Math.max(1, week.length));

/** Pyramid p. 50 and RP ch. 11: ~3500 kcal per pound of tissue, i.e. ~7700 kcal per kg. */
export const KCAL_PER_KG_TISSUE = 7700;

/** kcal of daily deficit per kg lost each week (RP ch. 11: weekly lb × 3500 ÷ 7). Same for every body. */
export const deficitFactor = (_p?: Profile): number => Math.round(KCAL_PER_KG_TISSUE / 7);

/** Obesity, for the protein rule below: BMI 30 or more. */
export const isObese = (p: Profile) => p.heightCm > 0 && p.weightKg / (p.heightCm / 100) ** 2 >= 30;

/**
 * Protein, g a day. Pyramid p. 89: 2.2–2.6 g/kg in a fat-loss phase; p. 92: 1.6–2.2 g/kg outside a deficit
 * (RP ch. 3 and 10: ~1 g/lb ≈ 2.2 g/kg, inside both). Pyramid p. 89–90: with obesity, total weight overshoots, so
 * protein in grams = height in cm (Andy Morgan's rule) — capped by the g/kg range so a short person is not over it.
 */
export function proteinG(p: Profile, deficit: boolean): number {
  const perKg = deficit ? 2.4 : 1.9;
  const byKg = perKg * p.weightKg;
  return round5(isObese(p) ? Math.min(p.heightCm, byKg) : byKg);
}

/** Pyramid p. 91: fat 15–25% of the calories in a deficit (middle: 20%); outside a deficit up to the mid-twenties. */
export const fatShare = (deficit: boolean) => (deficit ? 0.2 : 0.25);
/** Pyramid p. 92 and p. 201: never under 0.5 g/kg of fat nor 1 g/kg of carbohydrate. */
const ceil5 = (n: number) => Math.ceil(n / 5) * 5;
export const fatMinG = (p: Profile) => ceil5(0.5 * p.weightKg);
export const carbMinG = (p: Profile) => ceil5(1 * p.weightKg);

/** Splits what is left after protein; carbShare is the part of it that goes to carbohydrate. */
export function macrosFor(kcal: number, protein: number, carbShare: number): Macros {
  const rest = Math.max(0, kcal - protein * 4);
  return { kcal: Math.round(kcal), p: protein, c: round5((rest * carbShare) / 4), f: round5((rest * (1 - carbShare)) / 9) };
}

/** The carb share that gives the books' fat: fatShare of the calories, never under the minimum fat. */
export function bookCarbShare(p: Profile, kcal: number, protein: number, deficit: boolean): number {
  const rest = Math.max(1, kcal - protein * 4);
  const fatKcal = Math.max(kcal * fatShare(deficit), fatMinG(p) * 9);
  return Math.max(0, Math.min(1, 1 - fatKcal / rest));
}

/** The lowest calories the books allow: deficit protein + minimum fat + minimum carbohydrate (Pyramid p. 92). */
export const kcalFloor = (p: Profile) => proteinG(p, true) * 4 + fatMinG(p) * 9 + carbMinG(p) * 4;

export interface CutSetup { weeklyKg: number; deficit: number; kcal: number; floored: boolean }

/**
 * RP ch. 11: weekly loss in kg × 7700 ÷ 7 off the maintenance. Pyramid p. 92: when that would push fat or carbohydrate
 * under their minimum, the rate comes down instead (to 0.5%, rarely 0.3–0.4%) — here, the calories stop at the floor.
 */
export function cutSetup(p: Profile, maintenance: number, ratePct: number): CutSetup {
  const weeklyKg = (p.weightKg * ratePct) / 100;
  const deficit = Math.round(weeklyKg * deficitFactor(p));
  const wanted = maintenance - deficit;
  const kcal = Math.max(wanted, kcalFloor(p));
  return { weeklyKg, deficit: maintenance - kcal, kcal, floored: kcal > wanted };
}

/** RP ch. 9: a fat-loss phase lasts 6–12 weeks; then maintenance for ⅔ to 1× its length. */
export const CUT_MAX_WEEKS = 12;
export function cutTooLong(plan: Plan, date: string): string | null {
  if (plan.phase !== 'cut') return null;
  const weeks = Math.floor(days(plan.startDate, date) / 7);
  if (weeks < CUT_MAX_WEEKS) return null;
  return `Slăbești de ${weeks} săptămâni. Renaissance Diet (cap. 9): o fază de slăbire ține 6–12 săptămâni, apoi menținere cel puțin ${Math.ceil((weeks * 2) / 3)} săptămâni (⅔ din durată).`;
}

export function buildPlan(p: Profile, opts: {
  phase: Phase; startDate: string; ratePct: number; carbShare: number; maintenance: number;
  highDays: number[]; breaks: Plan['breaks']; pace: Pace; adjustments?: Adjustment[];
}): Plan {
  const deficit = opts.phase === 'cut';
  const kcal = deficit ? cutSetup(p, opts.maintenance, opts.ratePct).kcal : opts.maintenance;
  const protein = proteinG(p, deficit);
  const carbShare = bookCarbShare(p, kcal, protein, deficit);
  return {
    ...opts,
    carbShare,
    macros: macrosFor(kcal, protein, carbShare),
    proteinNoDeficit: proteinG(p, false),
    adjustments: opts.adjustments ?? [],
    floor: kcalFloor(p),
    fatMin: fatMinG(p),
    src: BOOKS_SRC,
  };
}

export const BOOKS_SRC = 'books-2026-12-06';
/** Pyramid p. 60 and p. 197, RP ch. 9: lose 0.5–1% of body weight a week. */
export const RATE_MIN = 0.5;
export const RATE_MAX = 1;
/** Pyramid p. 53: activity factors 1.3 to 2.2; 1.7 when unsure. */
export const clampActivity = (a: number) => Math.min(2.2, Math.max(1.3, a || 1.7));

/**
 * A plan saved under the old rules, rebuilt on the books: same phase, start, maintenance and refeed days; the rate pulled
 * into 0.5–1%; diet breaks of 1–2 weeks every 4–8 (Pyramid p. 129); the steps already taken from the scale kept.
 */
export function rebuildFromBooks(profile: Profile, old: Plan): Plan {
  const p = { ...profile, activity: clampActivity(profile.activity) };
  const breaks = old.breaks ? { on: Math.min(8, Math.max(4, old.breaks.on)), off: Math.min(2, Math.max(1, old.breaks.off)) } : null;
  const built = buildPlan(p, {
    phase: old.phase, startDate: old.startDate, ratePct: Math.min(RATE_MAX, Math.max(RATE_MIN, old.ratePct || 0.75)), carbShare: old.carbShare,
    maintenance: old.maintenance, highDays: old.highDays ?? [], breaks, pace: old.pace, adjustments: old.adjustments ?? [],
  });
  return { ...built, macros: built.adjustments.reduce((m, a) => shiftCarbsFat(m, a.pct, built.fatMin ?? 0), built.macros) };
}

function days(a: string, b: string): number { return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5); }

export const weekday = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;

export function isBreakWeek(plan: Plan, date: string): boolean {
  if (plan.phase !== 'cut' || !plan.breaks) return false;
  const week = Math.floor(days(plan.startDate, date) / 7);
  const cycle = plan.breaks.on + plan.breaks.off;
  return week >= 0 && week % cycle >= plan.breaks.on;
}

/** Pyramid p. 105: fibre 14 g per 1000 kcal (10 g also accepted), and never over 20% of the day's carbohydrate. */
const withFiber = (m: Macros, kind: DayTarget['kind'], label: string): DayTarget => {
  const fiberMin = Math.round((m.kcal / 1000) * 14);
  return { ...m, kind, label, fiberMin, fiberMax: Math.max(fiberMin, Math.round(m.c * 0.2)) };
};

/**
 * Refeed days (Pyramid p. 133–137): the refeed day is at maintenance, keeping the protein and fat of the deficit days and
 * raising only the carbohydrate; the other days carry the whole weekly deficit (5250 ÷ 6 instead of ÷ 7). Diet-break
 * weeks are at maintenance (p. 128–129).
 */
export function targetFor(plan: Plan, date: string): DayTarget {
  const m = plan.macros;
  if (isBreakWeek(plan, date)) {
    return withFiber(macrosFor(plan.maintenance, plan.proteinNoDeficit, plan.carbShare), 'break', 'Pauză de dietă · menținere');
  }
  const n = plan.highDays.length;
  if (plan.phase !== 'cut' || n === 0) return withFiber(m, 'normal', plan.phase === 'cut' ? 'Zi de deficit' : plan.phase === 'reverse' ? 'Revenire la menținere' : 'Menținere');
  const high = plan.maintenance;
  const low = (m.kcal * 7 - high * n) / (7 - n);
  const lowDay = macrosFor(low, m.p, plan.carbShare);
  if (plan.highDays.includes(weekday(date))) {
    const carbs = round5((high - m.p * 4 - lowDay.f * 9) / 4);
    return withFiber({ kcal: Math.round(high), p: m.p, c: carbs, f: lowDay.f }, 'high', 'Refeed · la menținere');
  }
  return withFiber(lowDay, 'low', 'Zi de deficit');
}

/**
 * Moves the calories by `pct` of the carbohydrate + fat calories; protein never moves (RP ch. 11).
 * Cutting: fat first, down to its minimum, then carbohydrate. Adding: carbohydrate first (RP ch. 11, table 11.4).
 */
export function shiftCarbsFat(m: Macros, pct: number, fatMin = 0): Macros {
  const delta = ((m.c * 4 + m.f * 9) * pct) / 100;
  let c = m.c, f = m.f;
  if (delta >= 0) c = round5(m.c + delta / 4);
  else {
    const fromFat = Math.min(-delta, Math.max(0, (m.f - fatMin) * 9));
    f = Math.max(fatMin, Math.round(m.f - fromFat / 9));
    c = Math.max(0, round5(m.c - (-delta - fromFat) / 4));
  }
  return { kcal: m.p * 4 + c * 4 + f * 9, p: m.p, c, f };
}
