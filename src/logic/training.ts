/* Reads the training plan and log of HYBRID or RUNG (through the cloud, see hybridfeed.ts and source.ts) and rates each day.
   The classes and thresholds below are this app's own rule. */
import { readFeed, weekOf } from './hybridfeed.ts';
import { addDays } from './review.ts';
import { feedSleep } from './source.ts';

export type Demand = 'high' | 'moderate' | 'low' | 'rest';
export const DEMAND_LABEL: Record<Demand, string> = { high: 'High demand', moderate: 'Moderate demand', low: 'Low demand', rest: 'Rest' };
export const CARB_LABEL: Record<Demand, string> = { high: 'High carb', moderate: 'Moderate carb', low: 'Lower carb', rest: 'Recovery' };

/** `alt` marks a slot with two options: only the picked one is here, `other` is what was left out. */
export interface Session { id: string; name: string; kind: string; min: number; focus?: string; alt?: { other: string; detail?: string }; part?: 'am' | 'pm' }
/** A session as done, kept apart from the plan. `detail`: the volume the log has, such as rounds or metres. */
export interface Logged { block?: string; name: string; kind: string; min: number; rpe?: number; detail?: string }
export interface Training {
  /** True when the plan came from HYBRID or RUNG through the cloud. */
  linked: boolean;
  /** Monday = 0. */
  week: Session[][];
  /** HYBRID's plan for each date (deloads and levels change it week to week); a date missing here uses `week`. */
  days?: Record<string, Session[]>;
  /** The day the linked app last sent its log. */
  sent?: string;
  log: Record<string, Logged[]>;
  /** Hours slept, as noted in Inner Beast. */
  sleep: Record<string, number>;
}

export interface Limits { high: number; moderate: number }
export const DEFAULT_LIMITS: Limits = { high: 55, moderate: 25 };

export type WeightKey = 'boxHard' | 'boxTech' | 'boxEasy' | 'footwork' | 'legs' | 'amrap' | 'workout' | 'row' | 'run' | 'thr' | 'long' | 'race' | 'coach' | 'routine' | 'walk';
export type Weights = Record<WeightKey, number>;
/** Effort per minute by session type. An estimate of this app, not a validated measure of carbohydrate needs. */
export const DEFAULT_WEIGHTS: Weights = { boxHard: 1, boxTech: 0.8, boxEasy: 0.3, footwork: 0.8, legs: 0.8, amrap: 1, workout: 0.7, row: 0.9, run: 0.6, thr: 1, long: 0.8, race: 1, coach: 0.6, routine: 0.2, walk: 0.2 };
export const WEIGHT_LABEL: Record<WeightKey, string> = { boxHard: 'Heavy bag and pads', boxTech: 'Technical kickboxing', boxEasy: 'Slow technique, distance', footwork: 'Jump rope, agility ladder', legs: 'Leg intervals', amrap: 'AMRAP', workout: 'Strength, calisthenics', row: 'Ski, Row, Engine Builder', run: 'Easy run, Zone 2', thr: 'Threshold, intervals', long: 'Long run', race: 'Race simulation', coach: 'Camera coach', routine: 'Mobility, stretching', walk: 'Walk' };

export interface Rules { limits: Limits; weights: Weights; boxStrength: boolean }
export const DEFAULT_RULES: Rules = { limits: DEFAULT_LIMITS, weights: DEFAULT_WEIGHTS, boxStrength: true };

/** What each kickboxing block trains, in the words of the plan (Inner Beast's FOCUS_LINE). */
export const FOCUS_LABEL: Record<string, string> = { jab: 'Jab, Teep & Footwork', move: 'Strikes & Movement', combo: 'Combinations', power: 'Dutch Combinations & Power', slow: 'Slow, Clean Technique', distance: 'Distance Work', pads: 'Thai Pads' };

/** The Hybrid365 week (2026-11-20 to 2026-12-09), kept for the tests and for comparing. */
export const HYBRID365_WEEK: Session[][] = [
  [{ id: 'mon-run', name: 'Easy Run (Zone 2)', kind: 'run', min: 30, alt: { other: 'Easy Row (Zone 2)' } }, { id: 'mon-upper', name: 'Upper Body (Strength)', kind: 'workout', min: 55 }, { id: 'mon-core', name: 'Core (Circuits)', kind: 'workout', min: 9 }],
  [{ id: 'tue-wu', name: 'Warm Up: Easy Run + Drills', kind: 'run', min: 12 }, { id: 'tue-thr', name: 'Threshold Run', kind: 'run', min: 29 }, { id: 'tue-cd', name: 'Cool Down: Easy Run', kind: 'run', min: 10 }],
  [{ id: 'wed-upper', name: 'Upper Body (Strength)', kind: 'workout', min: 60 }, { id: 'wed-cond', name: 'Engine Builder (Ski/Row)', kind: 'row', min: 14, alt: { other: 'Hybrid Circuit (10 Min AMRAP)', detail: '8 × 250 m' } }],
  [{ id: 'thu-run', name: 'Easy Run (Zone 2)', kind: 'run', min: 30, alt: { other: 'Easy Row (Zone 2)' } }, { id: 'thu-lower', name: 'Lower Body (Strength)', kind: 'workout', min: 55 }],
  [{ id: 'fri-upper', name: 'Upper Body (Strength + Power)', kind: 'workout', min: 65 }, { id: 'fri-emom', name: 'Power Finisher', kind: 'routine', min: 10 }, { id: 'fri-core', name: 'Core (Circuits)', kind: 'workout', min: 9 }],
  [{ id: 'sat-long', name: 'Long Run (Endurance)', kind: 'run', min: 60, alt: { other: 'Long Row (Endurance)' } }],
  [{ id: 'sun-walk', name: 'Light Walk / Easy Bike', kind: 'run', min: 8 }, { id: 'sun-flow', name: 'Mobility Flow (Full Body)', kind: 'routine', min: 12 }, { id: 'sun-stretch', name: 'Stretching', kind: 'routine', min: 12 }, { id: 'sun-foam', name: 'Foam Roll / Trigger Point', kind: 'routine', min: 6 }, { id: 'sun-breath', name: 'Deep Breathing / Mindset Reset', kind: 'breath', min: 5 }],
];

/** The week of HYBRID's "Sistemul 2" (2026-12-09 to 2026-12-12, replaced by the All Rounder), kept for the tests. */
export const SYS2_WEEK: Session[][] = [
  [{ id: 'mon-agil', name: 'Agility & Deceleration', kind: 'rounds', focus: 'legs', min: 15 }, { id: 'mon-lower', name: 'Lower Power (Trap Bar PAP + Hack Squat)', kind: 'workout', min: 40 }, { id: 'mon-pap', name: 'Contrast Plyometrics', kind: 'amrap', min: 10 }, { id: 'mon-z2', name: 'Zone 2 Recovery (PM)', kind: 'run', min: 35 }, { id: 'mon-core', name: 'Sit-ups', kind: 'workout', min: 8 }],
  [{ id: 'tue-fight', name: 'Fight Technique & Footwork', kind: 'rounds', focus: 'combo', min: 60 }, { id: 'tue-upper', name: 'Upper Hypertrophy 1 (PM)', kind: 'workout', min: 55 }, { id: 'tue-push', name: 'Push-up Density', kind: 'workout', min: 8 }],
  [{ id: 'wed-thr', name: 'Sub-Threshold Intervals (Norwegian 5×5)', kind: 'run', min: 45 }, { id: 'wed-core', name: 'Anti-Rotation Core & Mobility', kind: 'routine', min: 30 }],
  [{ id: 'thu-power', name: 'Upper Power (Speed Press + Rows)', kind: 'workout', min: 45 }, { id: 'thu-spar', name: 'Conditioned Sparring (PM)', kind: 'rounds', focus: 'power', min: 60 }],
  [{ id: 'fri-lower', name: 'Lower Hypertrophy (Legs)', kind: 'workout', min: 60 }, { id: 'fri-z2', name: 'Zone 2 Pre-Fatigue', kind: 'run', min: 28 }, { id: 'fri-core', name: 'Sit-ups', kind: 'workout', min: 8 }],
  [{ id: 'sat-upper', name: 'Upper Hypertrophy 2 (Aesthetics)', kind: 'workout', min: 35 }, { id: 'sat-emom', name: 'EMOM 6 (Push-ups, Pull-ups, V-ups)', kind: 'amrap', min: 8 }, { id: 'sat-sprint', name: 'Zone 6 Sprints (AirBike / Row)', kind: 'row', min: 8 }],
  [],
];

/** A normal week of HYBRID's "All Rounder" (2026-12-12, 16 weeks, AM lifting + PM fighting or cardio), with the ids
 *  and kinds HYBRID's cloud feed uses. Used until HYBRID's own plan arrives through the cloud. */
const am = (id: string, name: string, kind: string, min: number, focus?: string): Session => ({ id, name, kind, min, part: 'am', ...(focus ? { focus } : {}) });
const pm = (id: string, name: string, kind: string, min: number, focus?: string): Session => ({ id, name, kind, min, part: 'pm', ...(focus ? { focus } : {}) });
export const ALL_ROUNDER_WEEK: Session[][] = [
  [am('mon-am-d-speed', 'Speed and Plyometrics', 'rounds', 10, 'legs'), am('mon-am-c-sprint-thr', 'Sprints, Air Bike', 'run', 19), am('mon-am-lower-lifts', 'Lower Body, Hip Hinge', 'workout', 42), am('mon-am-bw', 'Bodyweight Work', 'workout', 14), pm('mon-pm-c-ana-thr', 'Anaerobic Intervals, Air Bike', 'run', 30)],
  [am('tue-am-upper-lifts', 'Upper Body, Push', 'workout', 47), am('tue-am-bw', 'Bodyweight Work', 'workout', 8), pm('tue-pm-f-tech', 'Kickboxing Technique', 'rounds', 60, 'combo'), pm('tue-pm-c-mlss-thr', 'MLSS+, Rower', 'run', 22)],
  [am('wed-am-d-agility', 'Agility and Plyometrics', 'rounds', 15, 'legs'), am('wed-am-bw', 'Bodyweight Work', 'workout', 13), am('wed-am-mob', 'Mobility', 'routine', 10), pm('wed-pm-c-nt-thr', 'Near Threshold, Rower', 'run', 40)],
  [am('thu-am-upper-lifts', 'Upper Body, Pull', 'workout', 31), am('thu-am-bw', 'Bodyweight Work', 'workout', 8), pm('thu-pm-f-spar', 'Kickboxing Sparring', 'rounds', 60, 'power'), pm('thu-pm-c-z2', 'Zone 2, Cycling', 'run', 30)],
  [am('fri-am-lower-lifts', 'Lower Body, Knee Bend', 'workout', 38), am('fri-am-bw', 'Bodyweight Work', 'workout', 14)],
  [am('sat-am-bw', 'Bodyweight Work', 'workout', 6), pm('sat-pm-c-lsd-long', 'Long Slow Distance', 'run', 50)],
  [am('sun-am-rec', 'Easy Recovery', 'routine', 30)],
];

/** What this app uses until HYBRID's plan arrives through the cloud. */
export const FALLBACK_WEEK: Session[][] = ALL_ROUNDER_WEEK;

/** Knee Armor and Kick Armor: a few minutes of isometrics and balance, prehab rather than a strength session. */
const prehab = (s: { kind: string; id?: string; name?: string }) => s.kind === 'workout' && (/^(knee|kick)-/.test(s.id ?? '') || /\bArmor\b/.test(s.name ?? ''));

/** The keys HYBRID's weeks use (Hybrid365, Sistemul 2, then the All Rounder), in the order the settings show them. */
export const HYBRID_KEYS: WeightKey[] = ['workout', 'amrap', 'thr', 'long', 'run', 'row', 'boxTech', 'boxHard', 'legs', 'walk', 'routine'];

export function weightKey(s: Pick<Session, 'kind' | 'focus'> & { id?: string; name?: string }): WeightKey | null {
  if (prehab(s)) return 'routine';
  const label = `${s.id ?? ''} ${s.name ?? ''}`;
  // Hybrid365 (2026-11-20): runs differ a lot in effort, and the Power Finisher is an EMOM, not mobility
  if (s.kind === 'run') {
    if (/threshold|-thr\b|interval|tempo/i.test(label)) return 'thr';
    if (/long run|long row|-long\b/i.test(label)) return 'long';
    if (/walk|bike/i.test(label)) return 'walk';
  }
  if (s.kind === 'routine' && /emom|power finisher/i.test(label)) return 'amrap';
  if (s.kind === 'rounds') {
    if (s.focus === 'slow' || s.focus === 'distance') return 'boxEasy';
    if (s.focus === 'power' || s.focus === 'move' || s.focus === 'pads') return 'boxHard';
    if (s.focus === 'rope' || s.focus === 'ladder') return 'footwork';
    return s.focus === 'legs' ? 'legs' : 'boxTech';
  }
  return (['amrap', 'workout', 'row', 'run', 'routine', 'walk', 'race', 'coach'] as const).find((k) => k === s.kind) ?? null;
}

export const weight = (s: Pick<Session, 'kind' | 'focus'> & { id?: string; name?: string }, w: Weights = DEFAULT_WEIGHTS): number => { const k = weightKey(s); return k ? w[k] ?? DEFAULT_WEIGHTS[k] : 0; };

/** Hard boxing rounds. Rope, ladder and leg intervals use the same timer but are not boxing. */
const combat = (s: Pick<Session, 'kind' | 'focus'>) => { const k = weightKey(s); return k === 'boxHard' || k === 'boxTech'; };
const strength = (s: Pick<Session, 'kind'> & { id?: string; name?: string }) => (s.kind === 'workout' || s.kind === 'amrap') && !prehab(s);
const legDay = (s: { id?: string; name?: string }) => /\bleg|lower|picioare|lunge/i.test(`${s.id ?? ''} ${s.name ?? ''}`);
/** Under this load, with nothing at moderate intensity for 10 minutes, the day is recovery (2026-11-15 review). */
export const RECOVERY_LOAD = 20;

export interface LoadPart { id: string; name: string; min: number; intensity: number; load: number; rpe?: number }
export interface Rating { demand: Demand; load: number; reason: string; parts: LoadPart[] }

/** Very hard sessions count more and very easy ones less, when the user rated them. */
const rpeBoost = (rpe?: number) => (rpe == null ? 1 : rpe >= 8 ? 1.2 : rpe <= 4 ? 0.85 : 1);

export function classify(list: (Pick<Session, 'kind' | 'focus' | 'name' | 'min'> & { id?: string; rpe?: number })[], rules: Partial<Rules> = {}): Rating {
  const r = { ...DEFAULT_RULES, ...rules };
  const real = list.filter((s) => weight(s, r.weights) > 0 && s.min > 0);
  if (!real.length) return { demand: 'rest', load: 0, reason: 'Fără antrenament solicitant.', parts: [] };
  const parts = real.map((s) => { const intensity = weight(s, r.weights); return { id: s.id ?? s.name, name: s.name, min: s.min, intensity, load: s.min * intensity * rpeBoost(s.rpe), ...(s.rpe != null ? { rpe: s.rpe } : {}) }; });
  const load = Math.round(parts.reduce((sum, p) => sum + p.load, 0));
  const named = real.filter((s) => weight(s, r.weights) >= 0.3).map((s) => s.name);
  const text = named.length ? named.join(' + ') : real.map((s) => s.name).join(' + ');
  if (r.boxStrength && real.some(combat) && real.some(strength)) return { demand: 'high', load, reason: `${text}: box și forță în aceeași zi.`, parts };
  // 2026-11-15 review: legs are the most muscle and the most glycogen; a long leg session is a HIGH day by itself
  if (real.some((s) => strength(s) && s.min >= 40 && legDay(s))) return { demand: 'high', load, reason: `${text}: zi de picioare, cea mai mare masă musculară.`, parts };
  if (load >= r.limits.high) return { demand: 'high', load, reason: `${text}: încărcare estimată ${load}.`, parts };
  if (load >= r.limits.moderate) return { demand: 'moderate', load, reason: `${text}: încărcare estimată ${load}.`, parts };
  // only light movement (a walk, mobility, breathing): a recovery day, the lowest carbs of the week
  if (load < RECOVERY_LOAD && !parts.some((p) => p.intensity >= 0.5 && p.min >= 10)) return { demand: 'rest', load, reason: `${text}: doar mișcare ușoară, zi de recuperare.`, parts };
  return { demand: 'low', load, reason: `${text}: efort ușor, încărcare estimată ${load}.`, parts };
}

type Store = { getItem(k: string): string | null };
type LogRow = { date: string; block?: string; name: string; kind: string; dur: number; data?: Record<string, unknown> };

/** The work the log recorded, in the units Inner Beast saved it. */
function volume(e: LogRow): string | undefined {
  const d = e.data ?? {};
  const n = (k: string) => Number(d[k]) || 0;
  if (e.kind === 'rounds' && n('rounds')) return `${n('rounds')}${n('planned') ? ` din ${n('planned')}` : ''} runde`;
  if (e.kind === 'row' && n('meters')) return `${n('meters').toLocaleString('ro-RO')}${n('target') ? ` din ${n('target').toLocaleString('ro-RO')}` : ''} m`;
  if (e.kind === 'run' && n('m')) return `${(n('m') / 1000).toFixed(1).replace('.', ',')} km`;
  if (e.kind === 'amrap' && n('rounds')) return `${n('rounds')} runde`;
  if (e.kind === 'workout' && Array.isArray(d['ex'])) return `${(d['ex'] as unknown[]).length} exerciții`;
  return undefined;
}

/** The training app may join the parts of a name with a middle dot; here a name reads as one phrase. */
const inWords = <T extends { name: string }>(x: T): T => ({ ...x, name: x.name.replace(/ · /g, ', ') });

export function readTraining(store: Store, today = localIso()): Training {
  // 2026-12-12: `beast:plan:v1` is published by ZENITH (the old Inner Beast / Hybrid365 week), not by HYBRID, so it is
  // never the week. HYBRID's plan and log come through the cloud (hybridfeed.ts); ZENITH's log is still read.
  const log: Training['log'] = {};
  let sleep: Training['sleep'] = {};
  try {
    const raw = store.getItem('beast:v1');
    const state = raw ? JSON.parse(raw) as { sleep?: Training['sleep']; log?: LogRow[] } : null;
    sleep = state?.sleep ?? {};
    for (const e of state?.log ?? []) {
      const rpe = Number(e.data?.['rpe']);
      (log[e.date] ??= []).push({ block: e.block, name: e.name, kind: e.kind, min: Math.round((Number(e.dur) || 0) / 60), rpe: Number.isFinite(rpe) && rpe > 0 ? rpe : undefined, detail: volume(e) });
    }
  } catch { /* unreadable log: plan only */ }
  const feed = readFeed(store);
  if (!feed) return { linked: false, week: FALLBACK_WEEK, log, sleep };
  for (const [d, list] of Object.entries(feed.log)) log[d] = [...(log[d] ?? []), ...list.map(inWords)];
  const days: Record<string, Session[]> = {};
  for (const [d, day] of Object.entries(feed.days)) days[d] = day.sessions.map(inWords);
  return { linked: true, week: weekOf(feed, today).map((day) => day.map(inWords)), days, sent: feed.today, log, sleep: { ...sleep, ...feedSleep(store) } };
}

function localIso(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

export type Status = 'planned' | 'done' | 'partial' | 'changed' | 'skipped' | 'cancelled';
export const STATUS_LABEL: Record<Status, string> = { planned: '', done: 'Făcut', partial: 'Parțial', changed: 'Schimbat', skipped: 'Sărit', cancelled: 'Anulat' };

export function sessionStatus(s: Session, done: Logged[], date: string, today: string, cancelled: string[] = [], known = true): Status {
  if (cancelled.includes(s.id)) return 'cancelled';
  const log = done.find((d) => d.block === s.id);
  if (log) {
    if (log.kind !== s.kind) return 'changed';
    return log.min > 0 && log.min < s.min * 0.7 ? 'partial' : 'done';
  }
  return date < today && known ? 'skipped' : 'planned';
}

/** Whether nothing in the log means nothing was done. It does not without a log in use around that day, nor on a day the
 *  linked app has not reported yet, or no longer does: its copy holds only the weeks around the present. */
export function logCovers(t: Training, date: string): boolean {
  if (t.log[date]?.length) return true;
  if (!t.linked) return Object.keys(t.log).some((d) => d >= addDays(date, -14) && d <= addDays(date, 14));
  return (t.sent == null || date < t.sent) && (t.days == null || t.days[date] != null);
}

export interface DayPlan { planned: Session[]; done: Logged[]; rating: Rating; basis: 'planned' | 'actual' | 'manual'; plannedRating: Rating; /** False on a day gone by the log says nothing about. */ known: boolean }

/** Past days are rated on what was done, today and later on the plan, and so is a past day the log says nothing about. A
 *  manual choice always wins. Cancelled sessions never count. */
export function dayPlan(t: Training, date: string, today: string, weekdayIdx: number, override?: Demand, rules?: Partial<Rules>, cancelled: string[] = []): DayPlan {
  const planned = t.days?.[date] ?? t.week[weekdayIdx] ?? [];
  const live = planned.filter((p) => !cancelled.includes(p.id));
  const done = t.log[date] ?? [];
  const known = date >= today || logCovers(t, date);
  const plannedRating = classify(live, rules);
  if (override) return { planned, done, known, plannedRating, basis: 'manual', rating: { ...plannedRating, demand: override, reason: 'Clasificare aleasă de tine.' } };
  // A block ticked by hand has no duration: the plan's minutes stand in for it.
  const actual = done.map((d) => { const p = planned.find((x) => x.id === d.block); return { ...d, id: d.block ?? d.name, focus: p?.focus, min: d.min || p?.min || 0 }; });
  if (date < today && known) return { planned, done, known, plannedRating, basis: 'actual', rating: done.length ? classify(actual, rules) : { demand: 'rest', load: 0, reason: live.length ? 'Antrenamentul planificat nu a fost făcut.' : 'Zi de odihnă.', parts: [] } };
  if (date === today && done.length) {
    const left = live.filter((p) => !done.some((d) => d.block === p.id));
    return { planned, done, known, plannedRating, basis: 'planned', rating: classify([...actual, ...left], rules) };
  }
  return { planned, done, known, plannedRating, basis: 'planned', rating: plannedRating };
}

/** Which option of a two-way slot is in the plan, in words. */
export function picks(list: Session[]): string[] {
  return list.filter((x) => x.alt).map((x) => `${x.name}${x.alt!.detail ? ` (${x.alt!.detail})` : ''}, nu ${x.alt!.other}`);
}

/** The first planned session of the day not yet in the log. */
export function nextSession(p: Pick<DayPlan, 'planned' | 'done'>, cancelled: string[] = []): Session | null {
  return p.planned.find((s) => s.min > 0 && !cancelled.includes(s.id) && !p.done.some((d) => d.block === s.id)) ?? null;
}
