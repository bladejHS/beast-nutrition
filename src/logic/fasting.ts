/* Fasting: three fixed protocols and the guided 8-week progression. Nothing here ever advances a phase by itself:
   only `decide` moves the program, and only when the user chooses. */
import { addDays } from './review.ts';
import { firstMealAt } from './shift.ts';

export type Fixed = '12:12' | '14:10' | '16:8';
export const FIXED: Fixed[] = ['12:12', '14:10', '16:8'];
export const fastHours = (p: Fixed) => Number(p.split(':')[0]);

export const PHASES: { name: string; ratio: Fixed; days: number; focus: string }[] = [
  { name: 'FOUNDATION', ratio: '12:12', days: 7, focus: 'Mese la ore constante.' },
  { name: 'ADAPTATION', ratio: '14:10', days: 7, focus: 'O fereastră de mâncat puțin mai scurtă.' },
  { name: 'CONSISTENCY', ratio: '16:8', days: 42, focus: 'O rutină constantă și ușor de ținut. Opțional.' },
];
export const PROGRAM_DAYS = 56;

export interface Ratings { energy: number; hunger: number; sleep: number; training: number; wellbeing: number; nutrition: number }
export interface Assessment extends Ratings { date: string; phase: number; dizzy: boolean; action: Decision }
export type Decision = 'advance' | 'repeat' | 'extend' | 'back' | 'stop' | 'skip' | 'stay';

export interface Progressive {
  phase: number;
  phaseStart: string;
  /** Days added with "extend". */
  extra: number;
  /** The user chose to stay on this ratio for as long as they like. */
  stay: boolean;
  pausedSince: string | null;
  /** Paused days inside the current phase. */
  pausedDays: number;
  startedAt: string;
  /** Days of earlier phases counted toward the 8 weeks. */
  doneBefore: number;
  assessments: Assessment[];
}

export interface FastState {
  /** What runs now: at most one, so schedules cannot conflict. */
  active: { type: 'fixed'; protocol: Fixed; since: string } | { type: 'prog' } | null;
  /** First hour of eating, "HH:MM". */
  eatStart: string;
  /** Per weekday (Monday = 0), for days with a different schedule. */
  dayStart: Record<number, string>;
  prog: Progressive | null;
  /** date → the fast was kept. */
  log: Record<string, boolean>;
  /** date → ratio that applied, kept when the schedule changes. */
  ratioLog: Record<string, Fixed>;
  history: { label: string; from: string; to: string }[];
  /** Weekly 24-hour fasts, kept next to the daily window (2026-12-13). */
  f24?: Fast24 | null;
}

/** Dinner to dinner: a fast day starts at `breakAt` the evening before and ends at `breakAt` on the day. */
export interface Fast24 { days: number[]; breakAt: string; since: string; log: Record<string, boolean> }

export const F24_MAX = 2;

export const freshF24 = (today: string): Fast24 => ({ days: [], breakAt: '19:00', since: today, log: {} });

/** At most two days a week and never two in a row, Monday and Sunday included. */
export function toggleF24Day(days: number[], day: number): { days: number[]; error: string } {
  if (days.includes(day)) return { days: days.filter((d) => d !== day), error: '' };
  if (days.length >= F24_MAX) return { days, error: 'Cel mult două zile de post de 24 h pe săptămână.' };
  if (days.some((d) => (d + 1) % 7 === day || (day + 1) % 7 === d)) return { days, error: 'Două zile de post la rând nu sunt permise. Lasă cel puțin o zi de mâncat între ele.' };
  return { days: [...days, day].sort((x, y) => x - y), error: '' };
}

export type F24Status = { fasting: true; minutesLeft: number; done: number } | { fasting: false; minutesToStart: number } | null;

/** `weekdayIdx` and `now` are today's weekday (Monday = 0) and minutes after midnight. */
export function f24Status(f: Fast24, weekdayIdx: number, now: number): F24Status {
  if (!f.days.length) return null;
  const at = toMin(f.breakAt);
  if (f.days.includes(weekdayIdx) && now < at) return { fasting: true, minutesLeft: at - now, done: 1440 - (at - now) };
  if (f.days.includes((weekdayIdx + 1) % 7) && now >= at) return { fasting: true, minutesLeft: 1440 - now + at, done: now - at };
  for (let k = 0; k < 8; k++) {
    const start = k * 1440 + at - now;
    if (start > 0 && f.days.includes((weekdayIdx + k + 1) % 7)) return { fasting: false, minutesToStart: start };
  }
  return null;
}

export const freshFasting = (): FastState => ({ active: null, eatStart: '10:00', dayStart: {}, prog: null, log: {}, ratioLog: {}, history: [] });

const diff = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

export const phaseLength = (p: Progressive) => (PHASES[p.phase]?.days ?? 0) + p.extra;

export function dayInPhase(p: Progressive, today: string): number {
  const paused = p.pausedDays + (p.pausedSince ? diff(p.pausedSince, today) : 0);
  return Math.max(0, diff(p.phaseStart, today) - paused) + 1;
}

export const daysLeft = (p: Progressive, today: string) => Math.max(0, phaseLength(p) - dayInPhase(p, today) + 1);
/** Planned days are over: an assessment is offered, nothing changes on its own. */
export const assessmentDue = (p: Progressive, today: string) => !p.stay && !p.pausedSince && dayInPhase(p, today) > phaseLength(p);
export const programPct = (p: Progressive, today: string) => Math.min(100, ((p.doneBefore + Math.min(dayInPhase(p, today) - 1, PHASES[p.phase]!.days)) / PROGRAM_DAYS) * 100);

export function currentRatio(f: FastState): Fixed | null {
  if (!f.active) return null;
  if (f.active.type === 'fixed') return f.active.protocol;
  if (!f.prog || f.prog.pausedSince) return null;
  return PHASES[f.prog.phase]!.ratio;
}

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0); };
const toTime = (m: number) => `${String(Math.floor(((m + 1440) % 1440) / 60)).padStart(2, '0')}:${String(((m + 1440) % 1440) % 60).padStart(2, '0')}`;

export interface Window { ratio: Fixed; start: string; end: string; eatMin: number }

export function windowFor(f: FastState, weekdayIdx: number): Window | null {
  const ratio = currentRatio(f);
  if (!ratio) return null;
  const start = f.dayStart[weekdayIdx] ?? f.eatStart;
  const eatMin = (24 - fastHours(ratio)) * 60;
  return { ratio, start, end: toTime(toMin(start) + eatMin), eatMin };
}

/** On a shift the window keeps its hour, unless it would open while the user still sleeps (the eight hours before waking up
 *  and the first half hour after): then it opens with the first meal. */
export function awakeWindow(w: Window, wake: string): Window {
  const since = (toMin(w.start) - toMin(wake) + 1440) % 1440;
  if (since >= 30 && since < 16 * 60) return w;
  const start = firstMealAt(wake);
  return { ...w, start, end: toTime(toMin(start) + w.eatMin) };
}

export interface Status { eating: boolean; minutesLeft: number }

/** Where `now` (minutes after midnight) sits in the day's window. Tomorrow's may open at another hour, and yesterday's may
 *  still be open past midnight. */
export function status(w: Window, now: number, next: Window | null = w, before: Window | null = w): Status {
  const start = toMin(w.start), late = before ? toMin(before.start) + before.eatMin - 1440 - now : 0;
  if (late > 0) return { eating: true, minutesLeft: late };
  if (now >= start && now < start + w.eatMin) return { eating: true, minutesLeft: start + w.eatMin - now };
  return { eating: false, minutesLeft: now < start ? start - now : 1440 - now + toMin((next ?? w).start) };
}

export function activate(f: FastState, next: FastState['active'], today: string): FastState {
  const out = { ...f, history: [...f.history] };
  const old = f.active;
  if (old) {
    out.history.push({ label: old.type === 'fixed' ? old.protocol : 'Progresiv', from: old.type === 'fixed' ? old.since : f.prog?.startedAt ?? today, to: today });
  }
  out.active = next;
  // the eight weeks do not run on while another rhythm is kept, or none
  if (f.prog && old?.type === 'prog' && next?.type !== 'prog' && !f.prog.pausedSince) out.prog = pause(f.prog, today);
  if (f.prog && next?.type === 'prog') out.prog = resume(f.prog, today);
  if (next?.type === 'prog' && !f.prog) {
    out.prog = { phase: 0, phaseStart: today, extra: 0, stay: false, pausedSince: null, pausedDays: 0, startedAt: today, doneBefore: 0, assessments: [] };
  }
  return out;
}

/** Warning signs from the assessment (1 to 10, 10 = best). `last`: there is no phase after this one. */
export function advice(r: Ratings, dizzy: boolean, last = false): { level: 'ok' | 'hold' | 'reduce'; text: string } {
  if (dizzy || r.energy <= 3 || r.training <= 3 || r.nutrition <= 3 || r.wellbeing <= 3) {
    return { level: 'reduce', text: 'Oboseala, amețeala, antrenamentele slabe sau mesele greu de atins sunt semne să scurtezi postul sau să oprești programul. Dacă persistă, discută cu un medic.' };
  }
  const low = Object.values(r).filter((v) => v <= 5).length;
  if (low >= 2) return { level: 'hold', text: 'Unele răspunsuri sunt la limită. Repetă faza sau rămâi aici cât e nevoie.' };
  return { level: 'ok', text: last ? 'Te simți bine și ai ajuns la capătul programului. Poți rămâne pe ritmul acesta cât vrei.' : 'Te simți bine. Poți avansa, dar poți și rămâne aici pentru totdeauna: nu e o competiție.' };
}

export function decide(p: Progressive, action: Decision, today: string, ratings?: Ratings, dizzy = false): Progressive {
  const out: Progressive = { ...p, assessments: [...p.assessments] };
  if (ratings) out.assessments.push({ ...ratings, date: today, phase: p.phase, dizzy, action });
  const fresh = (phase: number, doneBefore: number) => { out.phase = phase; out.doneBefore = doneBefore; out.phaseStart = today; out.extra = 0; out.pausedDays = 0; out.pausedSince = null; out.stay = false; };
  const counted = (phase: number) => PHASES.slice(0, phase).reduce((s, x) => s + x.days, 0);
  if ((action === 'advance' || action === 'skip') && p.phase < 2) fresh(p.phase + 1, counted(p.phase + 1));
  if (action === 'repeat') fresh(p.phase, p.doneBefore);
  if (action === 'back') { const to = Math.max(0, p.phase - 1); fresh(to, counted(to)); }
  if (action === 'extend') out.extra = p.extra + 7;
  if (action === 'stay') out.stay = true;
  return out;
}

export const pause = (p: Progressive, today: string): Progressive => ({ ...p, pausedSince: today });
export const resume = (p: Progressive, today: string): Progressive => ({ ...p, pausedDays: p.pausedDays + (p.pausedSince ? diff(p.pausedSince, today) : 0), pausedSince: null });

/** The days answered out of the last ones, today with them once it has its answer. */
export function adherence(f: FastState, today: string, days = 7) {
  let kept = 0, known = 0;
  for (let i = 0; i < days; i++) {
    const v = f.log[addDays(today, -i)];
    if (v != null) { known++; if (v) kept++; }
  }
  return { kept, known };
}
