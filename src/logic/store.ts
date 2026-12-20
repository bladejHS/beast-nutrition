import type { Chal } from './challenge.ts';
import { buildPlan, nearestActivity, predictedMaintenance, shiftCarbsFat, type Plan, type Profile } from './calc.ts';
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
  /** The day the plan was rebuilt on "Fat Loss Forever" from an engine the app no longer has (2026-12-20). */
  rebuilt?: string;
}

const KEY = 'beast-nutrition:v2';
export const MEALS = ['Masa 1', 'Masa 2', 'Masa 3', 'Masa 4', 'Masa 5'];
export const empty = (): State => ({ v: 1, profile: null, plan: null, days: {}, weights: {}, checkins: {}, custom: [], recent: [],
  fast: freshFasting(),
  fuel: { cycling: false, factors: { ...DEFAULT_FACTORS }, limits: { ...DEFAULT_LIMITS }, overrides: {}, snap: {}, sig: '', trainingHour: '17:00', prefs: { meals: 4, exclude: '', allergies: '', maxCook: 30, budget: 0 }, plan: {}, shopDone: [], packs: {},
    mode: 'auto', pattern: [null, null, null, null, null, null, null], sync: true, syncedWeek: null, sensitivity: 1, weights: { ...DEFAULT_WEIGHTS }, boxStrength: true, times: {}, shifts: {}, shiftDefs: structuredClone(DEFAULT_SHIFTS), preGap: 0, tolerance: 'normal', intra: true, dextrin: true, dextrinDays: {}, prefuel: true, cancelled: {}, feedback: {} },
  drinks: {}, sweat: [], waterMlKg: 35, remindMin: 0, supps: [], suppLog: {}, measures: [], reports: {}, backedUp: '', glp1: freshGlp1(), goal: null, labs: [], rx: [], challenges: [] });

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** 2026-12-20: the app follows only "Fat Loss Forever". A save made by the engine it had before carries that engine's
 *  state and a plan built by its rules; both go, and the plan is rebuilt by the book on the same profile and phase.
 *  The maintenance the user typed in as known stays, because the book prefers a measured maintenance to any formula.
 *  The split is held at the book's usual 55/45–60/40: on a deep cut with high protein, 70/30 leaves fat under 20% of the
 *  calories, where the book warns about testosterone. */
export function rebuildOnBook(d: Partial<State> & Record<string, unknown>, today: string): void {
  const old = d['viada'];
  for (const k of ['viada', 'physio', 'pilot']) delete d[k];
  if (!isRecord(old) || old['engine'] !== 'viada' || !d.plan || !d.profile) return;
  const answers = isRecord(old['answers']) ? old['answers'] : {};
  const known = typeof answers['knownTdee'] === 'number' ? answers['knownTdee'] : null;
  const profile: Profile = { ...d.profile, activity: nearestActivity(d.profile.activity) };
  const p = d.plan;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  d.profile = profile;
  d.plan = buildPlan(profile, {
    phase: p.phase, startDate: today, ratePct: p.phase === 'cut' ? clamp(p.ratePct || 0.6, 0.4, 1) : 0.6,
    carbShare: clamp(Math.round((p.carbShare || 0.6) * 20) / 20, 0.5, 0.6), maintenance: known ?? predictedMaintenance(profile),
    highDays: [], breaks: p.phase === 'cut' ? { on: 4, off: 1 } : null, pace: p.pace ?? 'm', adjustments: [],
  });
  d.rebuilt = today;
}

const localDay = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; };

/** Saved states from older versions get the fields added since. */
function withDefaults(d: Partial<State> & Record<string, unknown>): State {
  rebuildOnBook(d, localDay());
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
  return { ...base, ...d, fuel: { ...base.fuel, ...d.fuel } };
}

export function load(): State {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const st = withDefaults(JSON.parse(raw));
    // a rebuilt plan is saved at once: left unsaved, every launch would rebuild it again and restart its weeks
    if (st.rebuilt && raw.includes('"viada"')) save(st);
    return st;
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
  let data: Partial<State> & Record<string, unknown>;
  try { data = JSON.parse(text); } catch { throw new Error('Fișierul nu este un backup NUTRIX.'); }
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
