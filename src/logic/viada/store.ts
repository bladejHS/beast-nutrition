/* What the Viada engine keeps between visits (2026-12-11), and how an active plan becomes the app's Plan and week.
   2026-12-12, the user: "elimină vechiul sistem, mergem doar pe Alex Viada". Viada is the only engine: there is no way
   back to the Norton plan. `engine` stays in the saved data and now means "a Viada plan has been activated". */
import type { Plan, Profile } from '../calc.ts';
import type { ViadaDay } from '../cycle.ts';
import type { Demand } from '../training.ts';
import type { NutritionDecision } from './decision.ts';
import { DAY_CLASS_LABEL, type DayClass } from './demand.ts';
import { PHASE_LABEL, type NutritionPhase } from './energy.ts';
import type { GiEntry } from './gi.ts';
import type { Answers, ViadaSupp } from './profile.ts';
import type { DailyCheck, WeeklyReview } from './weekly.ts';

export interface PlanRecord {
  id: string;
  date: string;
  phase: NutritionPhase;
  ratePct: number;
  tdee: number;
  provisional: boolean;
  protein: number;
  fat: number;
  days: { cls: DayClass; kcal: number; p: number; c: number; f: number; fiber: number }[];
  adjustPct: number;
  /** The decisions that made it, in words, to compare and to explain a change. */
  why: string[];
}

export interface PlanChange { date: string; kind: string; from: number; to: number; why: string }

export interface ViadaState {
  engine: 'norton' | 'viada';
  answers: Answers;
  stage: number;
  supps: ViadaSupp[];
  gi: GiEntry[];
  daily: Record<string, DailyCheck>;
  reviews: Record<string, WeeklyReview>;
  adjustPct: number;
  changes: PlanChange[];
  records: PlanRecord[];
  activeId: string | null;
}

export const freshViada = (): ViadaState => ({ engine: 'norton', answers: {}, stage: 0, supps: [], gi: [], daily: {}, reviews: {}, adjustPct: 0, changes: [], records: [], activeId: null });

export const DEMAND_OF: Record<DayClass, Demand> = { competition: 'high', long_endurance: 'high', double: 'high', hi_endurance: 'high', strength: 'moderate', li_endurance: 'moderate', recovery: 'low', rest: 'rest' };

export function recordFrom(d: NutritionDecision, date: string, adjustPct: number): PlanRecord | null {
  const e = d.energyStrategy, m = d.macroStrategy;
  if (!e || !m || !d.readyForPlan) return null;
  return {
    id: `${date}-${Date.now().toString(36)}`, date, phase: e.phase.phase, ratePct: e.phase.ratePct, tdee: Math.round(e.energy.weeklyTdee / 7), provisional: e.energy.provisional,
    protein: m.protein, fat: m.fat, days: m.days.map((x) => ({ cls: x.cls, kcal: x.kcal, p: x.p, c: x.c, f: x.f, fiber: x.fiber })), adjustPct,
    why: d.traces.filter((t) => ['phase', 'protein', 'fat', 'carbs', 'calibration', 'provisional'].includes(t.id)).map((t) => t.text),
  };
}

export const activeRecord = (v: ViadaState): PlanRecord | null => (v.engine === 'viada' ? v.records.find((r) => r.id === v.activeId) ?? null : null);

export const viadaDays = (r: PlanRecord): ViadaDay[] => r.days.map((x) => ({ kcal: x.kcal, p: x.p, c: x.c, f: x.f, fiber: x.fiber, demand: DEMAND_OF[x.cls], label: `${DAY_CLASS_LABEL[x.cls]} · ${PHASE_LABEL[r.phase]}` }));

/** The app's Plan for the record: the week's average as the plan's macros, no Norton high days or breaks. */
export function toPlan(r: PlanRecord, startDate: string, old: Plan | null): Plan {
  const avg = (k: 'kcal' | 'p' | 'c' | 'f') => Math.round(r.days.reduce((t, x) => t + x[k], 0) / 7);
  const nonP = avg('c') * 4 + avg('f') * 9;
  return {
    phase: r.phase === 'CUT' ? 'cut' : r.phase === 'REVERSE' ? 'reverse' : 'maintain',
    startDate, ratePct: Math.abs(r.ratePct), carbShare: nonP > 0 ? Math.round(((avg('c') * 4) / nonP) * 100) / 100 : 0.7,
    maintenance: r.tdee, macros: { kcal: avg('kcal'), p: avg('p'), c: avg('c'), f: avg('f') }, proteinNoDeficit: r.protein,
    highDays: [], breaks: null, pace: old?.pace ?? 'm', adjustments: [],
  };
}

/** The Profile the rest of the app reads. Body fat stays the athlete's answer; when there is none, the earlier profile's
 *  value is kept (or a BMI-based estimate as the last resort), only for the screens built on it, never for this engine. */
export function toProfile(a: Answers, old: Profile | null): Profile | null {
  const kg = a['weightKg'], cm = a['heightCm'], age = a['age'], sex = a['sex'];
  if (typeof kg !== 'number' || typeof cm !== 'number' || typeof age !== 'number' || (sex !== 'm' && sex !== 'f')) return null;
  const bfAns = a['bfPct'];
  const bmi = kg / (cm / 100) ** 2;
  const deurenberg = Math.round(1.2 * bmi + 0.23 * age - 10.8 * (sex === 'm' ? 1 : 0) - 5.4);
  const bf = typeof bfAns === 'number' ? bfAns : old?.bf ?? Math.min(60, Math.max(5, deurenberg));
  const act: Record<string, number> = { sedentary: 1.3, light: 1.45, active: 1.6, heavy: 1.8 };
  const activity = typeof a['dailyActivity'] === 'string' ? act[a['dailyActivity']] ?? 1.55 : old?.activity ?? 1.55;
  return { sex, age, heightCm: cm, weightKg: kg, bf, activity, lifts: true };
}
