/* Daily monitoring and the weekly review (2026-12-11). Targets never move on one unusual day: the review looks at a
   full week, and a calorie change needs two weeks that agree. Every proposed change carries its reason. */
import type { NutritionPhase } from './energy.ts';
import type { Trace } from './kb.ts';

export interface DailyCheck {
  /** 1–5. */ energy: number;
  /** 1–5. */ appetite: number;
  /** 0 none … 3 strong. */ gi: number;
  /** 1–5. */ recovery: number;
  sleepH: number | null;
  /** How the planned fueling around training went. */
  fueling: 'full' | 'partial' | 'none' | 'na';
  /** 1–5 how the key session went, null without one. */
  session: number | null;
  note: string;
}

export interface DayIntake { date: string; kcal: number; p: number; c: number; logged: boolean }
export interface DayTargetLite { kcal: number; p: number; c: number }

export type ReviewAction = 'continue' | 'calories' | 'carbs' | 'protein' | 'timing' | 'intra' | 'hydration' | 'supplements' | 'info';
export const REVIEW_LABEL: Record<ReviewAction, string> = {
  continue: 'Continuă planul', calories: 'Modifică caloriile', carbs: 'Modifică carbohidrații', protein: 'Ajustează proteina (distribuția)',
  timing: 'Modifică orarul meselor', intra: 'Modifică alimentarea din efort', hydration: 'Modifică hidratarea', supplements: 'Revizuiește suplimentele', info: 'Mai e nevoie de date',
};

export interface WeeklyReview {
  monday: string;
  avgKg: number | null;
  prevAvgKg: number | null;
  /** % of body mass per week. */
  changePct: number | null;
  targetPct: number;
  weighIns: number;
  loggedDays: number;
  kcalAdherence: number | null;
  proteinAdherence: number | null;
  energyAvg: number | null;
  giAvg: number | null;
  sleepAvg: number | null;
  fuelingAvg: number | null;
  sessionAvg: number | null;
  trainingPct: number | null;
  action: ReviewAction;
  /** Calorie change to apply, percent; 0 = none. */
  adjustPct: number;
  /** True when the review is a performance decline (case I) or on track (case J). */
  declining: boolean;
  onTrack: boolean;
  reasons: string[];
  trace: Trace;
}

export interface WeeklyInput {
  monday: string;
  dates: string[];
  weights: Record<string, number>;
  intake: DayIntake[];
  targets: DayTargetLite[];
  checks: Record<string, DailyCheck>;
  giScores: number[];
  /** Planned and done training sessions of the week. */
  planned: number;
  done: number;
  phase: NutritionPhase;
  targetPct: number;
  previous: WeeklyReview | null;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : null);
const r1 = (v: number | null) => (v == null ? null : Math.round(v * 10) / 10);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export function weeklyReview(x: WeeklyInput): WeeklyReview {
  const kgs = x.dates.map((d) => x.weights[d]).filter((v): v is number => typeof v === 'number');
  const prevDates = x.dates.map((d) => addDays(d, -7));
  const prevKgs = prevDates.map((d) => x.weights[d]).filter((v): v is number => typeof v === 'number');
  const avgKg = mean(kgs), prevAvgKg = mean(prevKgs);
  const changePct = avgKg != null && prevAvgKg != null && kgs.length >= 3 && prevKgs.length >= 3 ? Math.round(((avgKg - prevAvgKg) / prevAvgKg) * 1000) / 10 : null;
  const logged = x.intake.filter((d) => d.logged);
  const inBand = logged.filter((d, i) => { const t = x.targets[x.intake.indexOf(d)] ?? x.targets[i]; return t && Math.abs(d.kcal - t.kcal) <= t.kcal * 0.1; });
  const kcalAdherence = logged.length ? Math.round((inBand.length / logged.length) * 100) : null;
  const proteinAdherence = logged.length ? Math.round((mean(logged.map((d) => { const t = x.targets[x.intake.indexOf(d)]; return t && t.p > 0 ? Math.min(1.2, d.p / t.p) : 1; })) ?? 0) * 100) : null;
  const checks = x.dates.map((d) => x.checks[d]).filter((c): c is DailyCheck => c != null);
  const energyAvg = r1(mean(checks.map((c) => c.energy)));
  const giAvg = r1(mean(checks.map((c) => c.gi)));
  const sleepAvg = r1(mean(checks.map((c) => c.sleepH).filter((v): v is number => v != null)));
  const fuelingAvg = r1(mean(checks.filter((c) => c.fueling !== 'na').map((c) => (c.fueling === 'full' ? 1 : c.fueling === 'partial' ? 0.5 : 0))));
  const sessionAvg = r1(mean(checks.map((c) => c.session).filter((v): v is number => v != null)));
  const trainingPct = x.planned > 0 ? Math.round((x.done / x.planned) * 100) : null;
  const giLog = mean(x.giScores);
  const reasons: string[] = [];
  let action: ReviewAction = 'continue', adjustPct = 0;
  const declining = (sessionAvg != null && sessionAvg <= 2.5) || (trainingPct != null && trainingPct < 70 && (energyAvg ?? 5) <= 2.5);
  const prevSlow = x.previous?.changePct != null && slow(x.phase, x.previous.changePct, x.targetPct);
  const prevFast = x.previous?.changePct != null && fast(x.phase, x.previous.changePct, x.targetPct);
  const base = { monday: x.monday, avgKg: r1(avgKg), prevAvgKg: r1(prevAvgKg), changePct, targetPct: x.targetPct, weighIns: kgs.length, loggedDays: logged.length, kcalAdherence, proteinAdherence, energyAvg, giAvg, sleepAvg, fuelingAvg, sessionAvg, trainingPct };
  const done = (why: string[], rule: string): WeeklyReview => ({ ...base, action, adjustPct, declining, onTrack: action === 'continue' && !declining && changePct != null && !slow(x.phase, changePct, x.targetPct) && !fast(x.phase, changePct, x.targetPct), reasons: why, trace: { id: `review-${x.monday}`, text: `${REVIEW_LABEL[action]}${adjustPct ? ` (${adjustPct > 0 ? '+' : ''}${adjustPct}% calorii)` : ''}.`, data: why, rule, provenance: 'PERSONALIZED_RESULT' } });
  if (kgs.length < 4 || logged.length < 4) {
    action = 'info';
    reasons.push(kgs.length < 4 ? `Doar ${kgs.length} cântăriri săptămâna asta (minimum 4).` : `Doar ${logged.length} zile notate în jurnal (minimum 4).`);
    return done(reasons, 'fără date suficiente, nicio schimbare');
  }
  if (kcalAdherence != null && kcalAdherence < 60) {
    reasons.push(`Doar ${kcalAdherence}% din zile au fost la ±10% de țintă: întâi respectarea planului, ținta nu se schimbă.`);
    return done(reasons, 'ținta nu se judecă pe zile nerespectate');
  }
  if ((giAvg != null && giAvg >= 1.5) || (giLog != null && giLog < 3)) {
    action = 'intra';
    reasons.push('Disconfort digestiv repetat: alimentarea din efort scade sau trece la forme lichide, cu alimente tolerate.');
    return done(reasons, 'cu probleme digestive nu se crește aportul din efort');
  }
  if (declining) {
    action = 'carbs'; adjustPct = x.phase === 'CUT' ? 3 : 0;
    reasons.push('Sesiunile au mers mai slab sau au fost sărite, cu energie scăzută: carbohidrații din zilele critice sunt primul lucru verificat.');
    if (x.phase === 'CUT') reasons.push('În deficit: +3% calorii, puse pe carbohidrați.');
    return done(reasons, 'performanță în scădere = energie și carbohidrați întâi');
  }
  if (changePct != null) {
    if (slow(x.phase, changePct, x.targetPct)) {
      if (prevSlow) {
        action = 'calories'; adjustPct = x.phase === 'CUT' ? -5 : 5;
        reasons.push(`Două săptămâni la rând sub jumătate din ritmul țintă (${changePct}% față de ${x.targetPct}%).`);
      } else reasons.push(`O săptămână mai lentă (${changePct}%): se așteaptă confirmarea săptămânii următoare.`);
    } else if (fast(x.phase, changePct, x.targetPct)) {
      if (prevFast || x.phase === 'CUT' && (energyAvg ?? 5) <= 2.5) {
        action = 'calories'; adjustPct = x.phase === 'CUT' ? 5 : -5;
        reasons.push(x.phase === 'CUT' ? `Slăbești prea repede (${changePct}% pe săptămână): mai multe calorii, ca să păstrezi mușchii și performanța.` : `Greutatea crește prea repede (${changePct}%).`);
      } else reasons.push(`O săptămână mai rapidă (${changePct}%): se așteaptă confirmarea.`);
    } else reasons.push(`Ritmul e în țintă (${changePct}% față de ${x.targetPct}%).`);
  }
  if (action === 'continue' && proteinAdherence != null && proteinAdherence < 85) { action = 'protein'; reasons.push(`Proteina a fost în medie ${proteinAdherence}% din țintă: împarte-o egal pe mese.`); }
  if (action === 'continue' && fuelingAvg != null && fuelingAvg < 0.5) { action = 'timing'; reasons.push('Alimentarea din jurul antrenamentului a lipsit des: mutăm mesele mai aproape de sesiuni.'); }
  if (sleepAvg != null && sleepAvg < 6) reasons.push(`Somn mediu ${String(sleepAvg).replace('.', ',')} h: refacerea e limitată de somn, nu de mâncare.`);
  return done(reasons, 'o schimbare de calorii cere două săptămâni care spun același lucru');
}

/** Under half the target pace (or, at maintenance, drifting over 0.5%). */
function slow(phase: NutritionPhase, change: number, target: number): boolean {
  if (phase === 'CUT') return change > target * 0.5;
  if (phase === 'LEAN_BULK') return change < Math.max(0.1, target * 0.5);
  if (phase === 'REVERSE') return false;
  return change < -0.5;
}
function fast(phase: NutritionPhase, change: number, target: number): boolean {
  if (phase === 'CUT') return change < target * 1.5;
  if (phase === 'LEAN_BULK') return change > Math.max(0.6, target * 2);
  if (phase === 'REVERSE') return change > 0.5;
  return change > 0.5;
}
