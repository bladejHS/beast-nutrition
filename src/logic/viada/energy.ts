/* DailyEnergyEngine (2026-12-11): BMR, expenditure per day, the nutritional phase and the weekly energy target.
   None of the formulas is Viada's: they are labelled EVIDENCE_EXTENSION in every trace. What is Viada's is the frame
   around them: no deficit that leaves an intense endurance block under-fuelled (pp. 238–239), energy for recovery as
   the first concern of a hybrid plan (p. 90), and no daily target taken from the 2.5 × BMR ceiling (p. 292). */
import { EXT, type Trace } from './kb.ts';
import { bool, fatClass, num, rankedObjectives, str, type Answers, type Body, type ObjectiveKey } from './profile.ts';
import type { DemandMap } from './demand.ts';

export type NutritionPhase = 'CUT' | 'MAINTENANCE' | 'REVERSE' | 'LEAN_BULK';
export const PHASE_LABEL: Record<NutritionPhase, string> = { CUT: 'Slăbire', MAINTENANCE: 'Menținerea performanței', REVERSE: 'Reverse diet', LEAN_BULK: 'Masă musculară (lean bulk)' };

export const KCAL_PER_KG_TISSUE = 7700;

export function bmr(b: Body): { kcal: number; method: 'katch' | 'mifflin' } {
  if (b.ffm != null) return { kcal: Math.round(370 + 21.6 * b.ffm), method: 'katch' };
  return { kcal: Math.round(10 * b.kg + 6.25 * b.heightCm - 5 * b.age + (b.sex === 'm' ? 5 : -161)), method: 'mifflin' };
}

/** Non-exercise activity: a multiple of BMR that already contains the thermic effect of food, without training. */
export const NEAT: Record<string, number> = { sedentary: 1.25, light: 1.4, active: 1.55, heavy: 1.75 };

export interface Energy {
  bmr: number;
  bmrMethod: 'katch' | 'mifflin';
  neat: number;
  /** BMR × NEAT, the same every day. */
  baseline: number;
  /** Per weekday, Monday first: baseline + that day's net training kcal, after calibration. */
  tdee: number[];
  weeklyTdee: number;
  /** 1 without calibration; measured ÷ modelled otherwise (kept within 0.8–1.2). */
  calibration: number;
  calibrated: 'none' | 'log' | 'answers' | 'known';
  provisional: boolean;
  traces: Trace[];
}

export interface Measured { kcal: number; usable: boolean; logged: number; span: number }

/** Expenditure from the answers' intake and weight 2–4 weeks ago, when both exist. */
export function fromAnswers(a: Answers): number | null {
  const kcal = num(a, 'curKcal'), now = num(a, 'weightKg'), past = num(a, 'weightPastKg'), weeks = num(a, 'weightPastWeeks');
  if (kcal == null || now == null || past == null || weeks == null || weeks < 2) return null;
  return Math.round(kcal - ((now - past) * KCAL_PER_KG_TISSUE) / (weeks * 7));
}

/** How far under the formula the estimate starts, and how far the scale may take it (measured ÷ modelled). */
const SLOW: Record<string, { start: number; floor: number; label: string }> = {
  normal: { start: 1, floor: 0.8, label: 'normal' },
  slow: { start: 0.9, floor: 0.75, label: 'lent' },
  very_slow: { start: 0.85, floor: 0.7, label: 'foarte lent' },
};

export function energyOf(b: Body, a: Answers, demand: DemandMap, measured: Measured | null): Energy {
  const base = bmr(b);
  const activity = str(a, 'dailyActivity') ?? 'light';
  const neat = NEAT[activity] ?? 1.4;
  const baseline = Math.round(base.kcal * neat);
  const model = demand.days.map((d) => baseline + d.kcal);
  const modelAvg = model.reduce((t, x) => t + x, 0) / 7;
  const traces: Trace[] = [{
    id: 'bmr', text: `Metabolism bazal ${base.kcal} kcal (${base.method === 'katch' ? 'din masa slabă' : 'fără compoziție corporală'}); activitatea zilnică ×${neat}.`,
    data: [`${b.kg} kg`, `${b.heightCm} cm`, `${b.age} ani`, b.ffm != null ? `masa slabă ${Math.round(b.ffm)} kg` : 'grăsime corporală necunoscută', `activitate: ${activity}`],
    rule: base.method === 'katch' ? '370 + 21,6 × masa slabă' : '10 × kg + 6,25 × cm − 5 × vârsta ± sex', provenance: 'EVIDENCE_EXTENSION', source: base.method === 'katch' ? EXT.katch : EXT.mifflin,
  }, {
    id: 'training-kcal', text: `Antrenamentul adaugă în medie ${Math.round(demand.weeklyKcal / 7)} kcal pe zi (net, fără partea de repaus, ca să nu fie numărată de două ori).`,
    data: [`${demand.weeklyMinutes} minute pe săptămână`, 'intensitatea fiecărei sesiuni'], rule: '(MET − 1) × kg × ore × partea lucrată efectiv', provenance: 'EVIDENCE_EXTENSION', source: EXT.compendium,
  }];
  let k = 1, calibrated: Energy['calibrated'] = 'none';
  const ans = fromAnswers(a);
  // a metabolism the athlete knows is slow: the formula starts lower and the scale may take it further down than usual
  const slow = SLOW[str(a, 'metabolism') ?? 'normal'] ?? SLOW['normal']!;
  // 2026-12-15, the user: "vreau să trec și caloriile pe care le știu eu că le am la menținere". Their number wins
  // over the formula and the log; the days keep their shape around it.
  const known = num(a, 'knownTdee');
  if (known != null && known > 0) {
    k = known / modelAvg; calibrated = 'known';
    traces.push({ id: 'calibration', text: `Menținerea ta: ${Math.round(known)} kcal pe zi, cum ai scris-o. Zilele grele primesc mai mult și cele ușoare mai puțin, media rămâne ${Math.round(known)}.`, data: ['caloriile de menținere pe care le știi'], rule: 'valoarea ta are prioritate față de formulă și jurnal', provenance: 'PERSONALIZED_RESULT' });
  } else if (measured?.usable && measured.kcal > 0) {
    k = clamp(measured.kcal / modelAvg, slow.floor, 1.2); calibrated = 'log';
    traces.push({ id: 'calibration', text: `Cheltuiala măsurată din jurnal și cântar: ${measured.kcal} kcal pe zi; modelul a fost ajustat cu ×${k.toFixed(2)}.`, data: [`${measured.logged} zile notate`, `${measured.span} zile de cântăriri`], rule: 'aport mediu − panta greutății × 7300', provenance: 'PERSONALIZED_RESULT' });
  } else if (ans != null && ans > 0) {
    k = clamp(ans / modelAvg, slow.floor, 1.2); calibrated = 'answers';
    traces.push({ id: 'calibration', text: `Din aportul declarat și schimbarea greutății: ~${ans} kcal pe zi; modelul a fost ajustat cu ×${k.toFixed(2)}.`, data: ['calorii pe zi acum', 'greutatea de acum 2–4 săptămâni'], rule: 'aport − Δkg × 7700 ÷ zile', provenance: 'PERSONALIZED_RESULT', source: EXT.kcalKg });
  }
  if (calibrated === 'none' && slow.start < 1) {
    k = slow.start;
    traces.push({ id: 'slow-metabolism', text: `Metabolism ${slow.label}: necesarul pornește cu ${Math.round((1 - slow.start) * 100)}% sub formulă, până când jurnalul și cântarul îl măsoară.`, data: ['răspunsul tău despre metabolism'], rule: 'formula supraestimează la cine slăbește greu; cântarul corectează apoi', provenance: 'PERSONALIZED_RESULT' });
  }
  const tdee = model.map((x) => Math.round(x * k));
  const provisional = calibrated === 'none';
  if (provisional) traces.push({ id: 'provisional', text: 'Necesarul e o estimare provizorie: fără aport cunoscut și trend de greutate, nimic nu l-a verificat încă.', data: [], rule: 'formulă fără calibrare', provenance: 'PERSONALIZED_RESULT' });
  return { bmr: base.kcal, bmrMethod: base.method, neat, baseline, tdee, weeklyTdee: tdee.reduce((t, x) => t + x, 0), calibration: k, calibrated, provisional, traces };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export interface PhaseChoice {
  phase: NutritionPhase;
  /** % of body mass per week: negative in a cut, positive in a bulk; 0 otherwise. */
  ratePct: number;
  /** kcal per day against expenditure (negative = deficit), before per-day shaping. */
  dailyDelta: number;
  traces: Trace[];
  /** True when the choice needs the athlete to rank two goals first. */
  blocked: boolean;
}

const has = (a: Answers, k: ObjectiveKey, min = 2) => rankedObjectives(a).some((o) => o.key === k && o.p >= min);
const PERFORMANCE: ObjectiveKey[] = ['running', 'sprint', 'aerobic', 'combat', 'tactical', 'hybrid', 'max_strength'];

export function weeksUntil(date: string | undefined, today: string): number | null {
  if (!date) return null;
  const d = (Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 864e5;
  return Number.isFinite(d) ? Math.floor(d / 7) : null;
}

/** Decision 04. `winner` holds the athlete's answer to a conflict (fat loss vs. the endurance block). */
/** The weekly rate the user's goal date asks for (logic/goal.ts goalPace), already held under the body-fat cap. */
export interface DateTarget { kg: number; date: string; pct: number; needPct: number; capped: boolean; at: number; why: 'pace' | 'reached' | 'stop'; force?: boolean }

export function choosePhase(b: Body, a: Answers, e: Energy, today: string, safetyHold: boolean, target: DateTarget | null = null): PhaseChoice {
  const traces: Trace[] = [];
  // the athlete's answer to "which wins" overrides the list order
  const picked = str(a, 'conflict.primary');
  const top = rankedObjectives(a).find((o) => o.key === picked) ?? rankedObjectives(a)[0];
  const fat = fatClass(b);
  const avg = e.weeklyTdee / 7;
  if (safetyHold) {
    traces.push({ id: 'phase', text: 'Faza rămâne menținere: un semnal de siguranță (sarcină, alăptare sau o tulburare de alimentație în istoric) cere evaluare de specialitate înainte de orice deficit.', data: ['răspunsurile de sănătate'], rule: 'fără deficit fără evaluare', provenance: 'VIADA_DERIVED', kb: ['hyb-interference'] });
    return { phase: 'MAINTENANCE', ratePct: 0, dailyDelta: 0, traces, blocked: false };
  }
  // reverse: eating well under what the body uses, with signs that it costs
  const cur = num(a, 'curKcal');
  const tired = (num(a, 'fatigue') ?? 0) >= 4 || (num(a, 'energy') ?? 5) <= 2 || str(a, 'perfTrend') === 'declining';
  if (cur != null && cur < avg * 0.75 && tired) {
    const step = Math.round(Math.min(avg - cur, cur * 0.1));
    traces.push({ id: 'phase', text: `Reverse diet: mănânci ${cur} kcal, sub trei sferturi din necesarul estimat (${Math.round(avg)}), iar oboseala sau performanța arată costul. Caloriile cresc treptat, câte ~${step} kcal.`, data: [`aport ${cur} kcal`, `necesar ~${Math.round(avg)} kcal`, 'oboseală / energie / trend de performanță'], rule: 'aport < 75% din necesar + semne de deficit relativ', provenance: 'VIADA_DERIVED', kb: ['peri-principle', 'hyb-interference'] });
    return { phase: 'REVERSE', ratePct: 0, dailyDelta: Math.round(cur + step - avg), traces, blocked: false };
  }
  // 2026-12-14, the user: a weight and a date set the deficit, recalculated from the scale's trend every time
  if (target && target.why !== 'pace') {
    traces.push({ id: 'phase', text: target.why === 'reached' ? `Menținere: trendul a ajuns la ținta ta de ${String(target.kg).replace('.', ',')} kg.` : 'Menținere: în ultimele 3 săptămâni dinaintea selecției testele se dau la menținere, cu glicogen plin.', data: [`ținta ${target.kg} kg, ${target.date}`], rule: 'ținta atinsă sau selecția aproape = fără deficit', provenance: 'EVIDENCE_EXTENSION' });
    return { phase: 'MAINTENANCE', ratePct: 0, dailyDelta: 0, traces, blocked: false };
  }
  if (target && target.pct > 0 && str(a, 'conflict.loss_vs_block') !== 'block') {
    const why: string[] = [`${String(target.kg).replace('.', ',')} kg până pe ${target.date}`];
    let delta = -(b.kg * (target.pct / 100) * KCAL_PER_KG_TISSUE) / 7;
    const cap = -Math.min(avg * 0.25, 1000);
    if (target.capped) why.push('data cere mai mult decât limita sigură pentru grăsimea ta');
    if (target.force) why.push('ai ales să prinzi ținta peste limitele sigure: rămâne doar pragul minim de calorii');
    else if (delta < cap) { delta = cap; why.push('deficitul e limitat la 25% din necesar și cel mult 1000 kcal'); }
    const rate = Math.round(((-delta * 7) / KCAL_PER_KG_TISSUE / b.kg) * 1000) / 10;
    traces.push({ id: 'phase', text: `Slăbire după data ta: ~${rate.toString().replace('.', ',')}% pe săptămână (${Math.round(-delta)} kcal deficit mediu pe zi), recalculat la fiecare cântărire.`, data: why, rule: target.force ? 'ritmul cerut de dată, ales peste limitele sigure' : 'ritmul cerut de dată, sub limita pe grăsime și sub 25% / 1000 kcal', provenance: 'EVIDENCE_EXTENSION' });
    return { phase: 'CUT', ratePct: -rate, dailyDelta: Math.round(delta), traces, blocked: false };
  }
  const wantsLoss = (has(a, 'fat_loss') || (num(a, 'weightChangeKg') ?? 0) < 0) && str(a, 'conflict.loss_vs_hypertrophy') !== 'muscle';
  const weeksToEvent = weeksUntil(str(a, 'eventDate'), today);
  const block = bool(a, 'enduranceBlock') === true || str(a, 'eventType') === 'ultra';
  // pp. 238–239: the goal weight is reached before an intense endurance block, never during it
  if (wantsLoss && block) {
    const winner = str(a, 'conflict.loss_vs_block');
    if (!winner) {
      traces.push({ id: 'phase', text: 'Slăbirea și blocul de anduranță se bat cap în cap: alegerea ta e necesară înainte de a fixa faza.', data: ['obiectiv de slăbire', 'bloc intens de anduranță'], rule: 'conflict nerezolvat = nu aleg eu', provenance: 'VIADA_DERIVED', kb: ['hyb-ultra-weight', 'hyb-goals'] });
      return { phase: 'MAINTENANCE', ratePct: 0, dailyDelta: 0, traces, blocked: true };
    }
    if (winner === 'block' || (weeksToEvent != null && weeksToEvent < 8)) {
      traces.push({ id: 'phase', text: weeksToEvent != null && weeksToEvent < 8 && winner !== 'block' ? `Menținere: până la eveniment sunt ${weeksToEvent} săptămâni, prea puțin ca slăbirea să se termine înaintea blocului.` : 'Menținere: ai ales blocul de anduranță. În bloc se mănâncă cât e nevoie ca să nu pierzi greutate.', data: ['alegerea ta', weeksToEvent != null ? `${weeksToEvent} săptămâni până la eveniment` : 'fără dată'], rule: 'fără slăbire nerezolvată în blocul intens', provenance: 'BOOK_DIRECT', kb: ['hyb-ultra-weight'] });
      return { phase: 'MAINTENANCE', ratePct: 0, dailyDelta: 0, traces, blocked: false };
    }
  }
  const perfFirst = top ? PERFORMANCE.includes(top.key) : false;
  if (wantsLoss && (fat === 'high' || fat === 'moderate' || top?.key === 'fat_loss')) {
    let rate = fat === 'high' ? 0.75 : fat === 'moderate' ? 0.5 : 0.35;
    const why: string[] = [`grăsime ${fat === 'high' ? 'ridicată' : fat === 'moderate' ? 'moderată' : 'scăzută'}`];
    if (perfFirst) { rate *= 0.67; why.push('performanța e pe primul loc'); }
    if ((num(a, 'sleepH') ?? 8) < 6.5 || (num(a, 'fatigue') ?? 0) >= 4) { rate = Math.min(rate, 0.5); why.push('somn sau oboseală care limitează refacerea'); }
    if (block && weeksToEvent != null) why.push(`slăbirea se termină cu ~4 săptămâni înaintea blocului (${weeksToEvent} săpt. până la eveniment)`);
    let delta = -(b.kg * (rate / 100) * KCAL_PER_KG_TISSUE) / 7;
    const cap = -Math.min(avg * 0.25, 1000);
    if (delta < cap) { delta = cap; why.push('deficitul e limitat la 25% din necesar și cel mult 1000 kcal'); }
    rate = Math.round(((-delta * 7) / KCAL_PER_KG_TISSUE / b.kg) * 1000) / 10;
    traces.push({ id: 'phase', text: `Slăbire cu ~${rate.toString().replace('.', ',')}% din greutate pe săptămână (${Math.round(-delta)} kcal deficit mediu pe zi).`, data: why, rule: 'ritm după grăsime: 0,75 / 0,5 / 0,35% pe săptămână; ×0,67 cu performanța pe primul loc', provenance: 'EVIDENCE_EXTENSION', source: EXT.rate });
    return { phase: 'CUT', ratePct: -rate, dailyDelta: Math.round(delta), traces, blocked: false };
  }
  const bulkAllowed = str(a, 'conflict.muscle_vs_running') !== 'running' && str(a, 'conflict.loss_vs_hypertrophy') !== 'loss';
  if (bulkAllowed && (has(a, 'hypertrophy', 3) || (top?.key === 'max_strength' && (num(a, 'weightChangeKg') ?? 0) > 0)) && fat !== 'high') {
    const years = num(a, 'ageStrength') ?? num(a, 'trainingAgeYears') ?? 1;
    const rate = years >= 3 ? 0.15 : years >= 1 ? 0.25 : 0.35;
    const delta = Math.min((b.kg * (rate / 100) * KCAL_PER_KG_TISSUE) / 7, avg * 0.1);
    traces.push({ id: 'phase', text: `Lean bulk: surplus mic, ~${Math.round(delta)} kcal pe zi, pentru ~${String(rate).replace('.', ',')}% pe săptămână.`, data: [`${years} ani de forță`, `grăsime ${fat === 'lean' ? 'scăzută' : 'moderată'}`], rule: 'surplus după experiență: 0,35 / 0,25 / 0,15% pe săptămână, cel mult 10% din necesar', provenance: 'EVIDENCE_EXTENSION', source: EXT.bulk });
    return { phase: 'LEAN_BULK', ratePct: rate, dailyDelta: Math.round(delta), traces, blocked: false };
  }
  traces.push({ id: 'phase', text: 'Menținerea performanței: energie la nivelul cheltuielii, ca toate sesiunile să aibă combustibil.', data: [top ? `obiectiv principal: ${top.key}` : 'fără obiectiv principal'], rule: 'fără deficit automat', provenance: 'VIADA_DERIVED', kb: ['hyb-interference'] });
  return { phase: 'MAINTENANCE', ratePct: 0, dailyDelta: 0, traces, blocked: false };
}
