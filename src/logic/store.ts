import type { Chal } from './challenge.ts';
import { buildPlan, shiftCarbsFat, type Plan, type Profile } from './calc.ts';
import { freshGlp1, type Glp1 } from './glp1.ts';
import type { Rx } from './rx.ts';
import type { Goal } from './goal.ts';
import type { LabResult } from './labs.ts';
import type { CheckIn } from './review.ts';
import type { Food } from './foods.ts';
import { freshFasting, type FastState } from './fasting.ts';
import { DEFAULT_FACTORS, OLD_FACTORS, type Factors } from './carbs.ts';
import { DEFAULT_LIMITS, DEFAULT_WEIGHTS, type Demand, type Limits, type Session, type Weights } from './training.ts';
import type { Feedback } from './insights.ts';
import type { Tolerance } from './timing.ts';
import { DEFAULT_SHIFTS, type Shift, type ShiftDef } from './shift.ts';
import { MICRO_KEYS, type Drink, type Measure, type MicroKey, type Supp, type SweatTest } from './wellness.ts';
import type { Meal, Prefs } from './mealplan.ts';
import type { Report } from './report.ts';
import { freshPhysio, type Physio } from './physio.ts';
import { freshViada, type ViadaState } from './viada/store.ts';

export interface Entry {
  id: string; name: string; g: number; kcal: number; p: number; c: number; f: number; fiber: number; m?: Partial<Record<MicroKey, number>>;
  /** Grams in one serving, when it was added by servings (2026-11-28): the editor then speaks in servings too. */
  pg?: number;
  /** The planned meal this came from, so changing that meal changes what was logged. */
  from?: string;
}

/** What a day's fuel target was, frozen once the day is over. `b`: the plan's carbs that day, missing on older snapshots. `planned`: the class before training happened. */
export interface Snap { c: number; kcal: number; p: number; f: number; b?: number; demand: Demand; planned?: Demand; load?: number; reason: string }

export interface Fuel {
  cycling: boolean;
  factors: Factors;
  limits: Limits;
  overrides: Record<string, Demand>;
  snap: Record<string, Snap>;
  /** Signature of the week's demand, to notice schedule changes. */
  sig: string;
  trainingHour: string;
  prefs: Prefs;
  plan: Record<string, Meal[]>;
  shopDone: string[];
  /** Pack sizes the user corrected on the shopping list, by the item's name (src/logic/shop.ts). */
  packs: Record<string, number>;
  /** 'manual': only the classes the user sets. */
  mode: 'auto' | 'manual';
  /** 2026-11-21, the user: "lasă-mă pe mine să aleg în ce zile le pun". The class of each weekday, Monday first, in manual mode. */
  pattern: (Demand | null)[];
  /** Off: keeps using `syncedWeek`, the last plan read from Inner Beast. */
  sync: boolean;
  syncedWeek: Session[][] | null;
  /** Above 1 the same training rates higher. */
  sensitivity: number;
  weights: Weights;
  boxStrength: boolean;
  /** Monday = 0 → training time, when it differs from `trainingHour`. */
  times: Record<number, string>;
  /** 2026-11-21, the user works in three shifts: date → that day's shift. A shift beats `times` and `trainingHour`. */
  shifts: Record<string, Shift>;
  /** When the user wakes up and trains on each kind of shift. */
  shiftDefs: Record<Shift, ShiftDef>;
  /** Minutes between the pre-workout meal and training; 0 = from the tolerance. */
  preGap: number;
  tolerance: Tolerance;
  intra: boolean;
  /** Cyclic dextrin during the hard sessions (2026-11-16): the meal plan leaves its carbs for it. */
  dextrin: boolean;
  /** 2026-11-21, the user: an ON/OFF for the intra-workout dextrin, with the macros following it. date → on/off; missing = `dextrin`. */
  dextrinDays: Record<string, boolean>;
  /** An easy day before a HIGH day gets a moderate share of the carbs. */
  prefuel: boolean;
  /** date → sessions the user cancelled. */
  cancelled: Record<string, string[]>;
  feedback: Record<string, Feedback>;
}

export interface State {
  v: 1;
  profile: Profile | null;
  plan: Plan | null;
  /** date → 4 meals. */
  days: Record<string, Entry[][]>;
  weights: Record<string, number>;
  /** Monday of the week → check-in. */
  checkins: Record<string, CheckIn>;
  custom: Food[];
  recent: Food[];
  fast: FastState;
  fuel: Fuel;
  drinks: Record<string, Drink[]>;
  sweat: SweatTest[];
  waterMlKg: number;
  remindMin: number;
  supps: Supp[];
  suppLog: Record<string, string[]>;
  measures: Measure[];
  reports: Record<string, Report>;
  /** Date of the last backup downloaded. */
  backedUp: string;
  /** Semaglutide alongside the plan (logic/glp1.ts). */
  glp1: Glp1;
  /** The final weight and the selection date (logic/goal.ts). */
  goal: Goal | null;
  /** Blood test results (logic/labs.ts). */
  labs: LabResult[];
  /** Other prescribed treatments under Peptide (logic/rx.ts). */
  rx: Rx[];
  /** Provocări 0 Zahăr / Fast-food / Junk food (logic/challenge.ts). */
  challenges: Chal[];
  /** The Norton pilot's switch and log, removed 2026-12-12 (Viada only); kept so old saves and backups still load. */
  pilot?: { on: boolean; last?: string; log: PilotEntry[] };
  /** Glycogen, digestion, kidneys, electrolytes and the non-protein supplements (logic/physio.ts, 2026-12-09). */
  physio: Physio;
  /** The Viada engine, the only one since 2026-12-12: onboarding, decisions, monitoring (logic/viada). 'norton' = no Viada plan activated yet. */
  viada: ViadaState;
}

/** One thing the pilot did, kept so Corp can show a log of it and the user can undo the last one. */
export interface PilotEntry { date: string; kind: string; from: number; to: number; why: string }

const KEY = 'beast-nutrition:v2';
export const MEALS = ['Masa 1', 'Masa 2', 'Masa 3', 'Masa 4', 'Masa 5'];
export const empty = (): State => ({ v: 1, profile: null, plan: null, days: {}, weights: {}, checkins: {}, custom: [], recent: [],
  fast: freshFasting(),
  fuel: { cycling: false, factors: { ...DEFAULT_FACTORS }, limits: { ...DEFAULT_LIMITS }, overrides: {}, snap: {}, sig: '', trainingHour: '17:00', prefs: { meals: 4, exclude: '', allergies: '', maxCook: 30, budget: 0 }, plan: {}, shopDone: [], packs: {},
    mode: 'auto', pattern: [null, null, null, null, null, null, null], sync: true, syncedWeek: null, sensitivity: 1, weights: { ...DEFAULT_WEIGHTS }, boxStrength: true, times: {}, shifts: {}, shiftDefs: structuredClone(DEFAULT_SHIFTS), preGap: 0, tolerance: 'normal', intra: true, dextrin: true, dextrinDays: {}, prefuel: true, cancelled: {}, feedback: {} },
  drinks: {}, sweat: [], waterMlKg: 35, remindMin: 0, supps: [], suppLog: {}, measures: [], reports: {}, backedUp: '', glp1: freshGlp1(), goal: null, labs: [], rx: [], challenges: [], pilot: { on: false, log: [] }, physio: freshPhysio(), viada: freshViada() });

/** Saved states from older versions get the fields added since. */
function withDefaults(d: Partial<State>): State {
  const base = empty();
  const f = d.fuel?.factors;
  if (f && (Object.keys(OLD_FACTORS) as (keyof typeof OLD_FACTORS)[]).every((k) => f[k] === OLD_FACTORS[k])) d.fuel!.factors = { ...DEFAULT_FACTORS };
  // 2026-12-06: a plan rebuilt for a few hours on other books (it carries `src`) goes back to this method, 70/30 split
  if (d.plan && d.profile && 'src' in d.plan) {
    const { phase, startDate, ratePct, maintenance, highDays, breaks, pace, adjustments } = d.plan;
    const built = buildPlan(d.profile, { phase, startDate, ratePct, carbShare: 0.7, maintenance, highDays, breaks, pace, adjustments });
    d.plan = { ...built, macros: built.adjustments.reduce((m, a) => shiftCarbsFat(m, a.pct), built.macros) };
  }
  const rp = { high: 1.33, moderate: 1, low: 0.67, rest: 0.33 };
  const g = d.fuel?.factors;
  if (g && (Object.keys(rp) as (keyof typeof rp)[]).every((k) => g[k] === rp[k])) d.fuel!.factors = { ...DEFAULT_FACTORS };
  return { ...base, ...d, fuel: { ...base.fuel, ...d.fuel }, physio: { ...base.physio, ...d.physio }, viada: { ...base.viada, ...d.viada } };
}

export function load(): State {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    return raw ? withDefaults(JSON.parse(raw) as Partial<State>) : empty();
  } catch {
    // A damaged save is kept aside, so the empty state that follows cannot overwrite it.
    try { if (raw) localStorage.setItem(`${KEY}:damaged`, raw); } catch { /* storage refused: nothing more can be done */ }
    return empty();
  }
}

/** True when a damaged save was set aside. */
export const hasDamagedSave = () => { try { return localStorage.getItem(`${KEY}:damaged`) != null; } catch { return false; } };

/** False when the browser refused to save. */
export function save(s: State): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

/** Refuses a file that would leave the app unusable, before it replaces anything. */
export function parseBackup(text: string): State {
  let data: Partial<State>;
  try { data = JSON.parse(text) as Partial<State>; } catch { throw new Error('Fișierul nu este un backup NUTRIX.'); }
  if (data?.v !== 1 || typeof data.days !== 'object' || data.days === null) throw new Error('Fișierul nu este un backup NUTRIX.');
  const macros = data.plan?.macros, who = data.profile;
  if (data.plan != null && !(macros && macros.kcal > 0 && macros.p > 0)) throw new Error('Backup-ul nu are un plan valid.');
  if (who != null && !(who.age > 0 && who.weightKg > 0 && who.bf > 0)) throw new Error('Backup-ul nu are un profil valid.');
  return withDefaults(data);
}

export const dayMeals = (s: State, date: string): Entry[][] => MEALS.map((_, i) => s.days[date]?.[i] ?? []);

export function totals(meals: Entry[][]) {
  const t = { kcal: 0, p: 0, c: 0, f: 0, fiber: 0 };
  for (const e of meals.flat()) {
    t.kcal += e.kcal; t.p += e.p; t.c += e.c; t.f += e.f; t.fiber += e.fiber;
  }
  return t;
}

export function entryFrom(food: Pick<Food, 'name' | 'kcal' | 'p' | 'c' | 'f' | 'fiber'> & { micro?: (number | null)[] }, g: number): Entry {
  const k = g / 100;
  const r = (n: number) => Math.round(n * k * 10) / 10;
  const m: Entry['m'] = {};
  food.micro?.forEach((v, i) => { if (v != null) m[MICRO_KEYS[i]!] = Math.round(v * k * 100) / 100; });
  return { id: crypto.randomUUID(), name: food.name, g, kcal: Math.round(food.kcal * k), p: r(food.p), c: r(food.c), f: r(food.f), fiber: r(food.fiber), ...(food.micro ? { m } : {}) };
}

/**
 * Swaps what a planned meal logged for `next` (empty = takes it out of the log), staying in the same meal slot.
 * Null when that meal was logged without a link, so nothing can be replaced safely.
 */
export function relog(days: Entry[][], mealId: string, next: Entry[], fallbackSlot: number, wasLogged: boolean): Entry[][] | null {
  const slot = days.findIndex((d) => d.some((e) => e.from === mealId));
  if (slot < 0 && wasLogged) return null;
  const at = slot >= 0 ? slot : fallbackSlot;
  return days.map((d, i) => { const kept = d.filter((e) => e.from !== mealId); return i === at ? [...kept, ...next.map((e) => ({ ...e, from: mealId }))] : kept; });
}
