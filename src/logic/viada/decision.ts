/* NutritionDecisionEngine and NutritionNextActionEngine (2026-12-11): turns the onboarding answers into a strategy,
   in the order of the brief (decisions 01–12), and picks one next step. Deterministic: the same answers always give
   the same numbers, and every number carries a trace of the data, the rule and where the rule comes from. */
import { analyzeWeek, DAY_CLASS_LABEL, type DemandMap } from './demand.ts';
import { choosePhase, energyOf, PHASE_LABEL, weeksUntil, type Energy, type Measured, type PhaseChoice } from './energy.ts';
import { giProfile, practiceProtocol, type GiEntry, type GiProfile } from './gi.ts';
import { hydrationPlan, type HydrationPlan, type SweatTrial } from './hydration.ts';
import type { Trace } from './kb.ts';
import { buildWeek, type MacroPlan } from './macros.ts';
import { periBlocks, type PeriPlan } from './peri.ts';
import {
  bodyOf, bool, completeness, fatClass, num, OBJECTIVES, rankedObjectives, sessionQuestions, str,
  type Answers, type Body, type ViadaSupp,
} from './profile.ts';
import { safetyFlags, supplementVerdicts, type SafetyFlag, type SuppVerdict } from './supps.ts';
import type { Session } from '../training.ts';

export interface Conflict {
  id: string;
  title: string;
  tradeoff: string;
  nutrition: string;
  /** The answer key the athlete's choice is stored under, and the choices. Null: shown, nothing to choose. */
  key: string | null;
  options: [string, string][];
  blocking: boolean;
  resolved: boolean;
}

export type CaseId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
export type ActionTarget = 'onboarding' | 'conflict' | 'safety' | 'gi' | 'sweat' | 'log' | 'week' | 'review' | 'plan';
export interface NextAction { case: CaseId; title: string; reason: string; steps: string[]; target: ActionTarget; stage?: number }

export interface MealStrategy { meals: number; times: string[]; preIndex: number | null; postIndex: number | null; proteinPerMeal: number; notes: string[] }

export interface WeekSignal { declining: boolean; onTrack: boolean; weeks: number }

export interface DecisionInput {
  answers: Answers;
  week: Session[][];
  supps: ViadaSupp[];
  gi: GiEntry[];
  sweat: SweatTrial[];
  measured: Measured | null;
  today: string;
  glp1: boolean;
  /** Calories moved by the weekly reviews, percent. */
  adjustPct: number;
  signal: WeekSignal | null;
}

export interface NutritionDecision {
  profileCompleteness: number;
  missingInformation: string[];
  priorityConflicts: string[];
  conflicts: Conflict[];
  safetyFlags: string[];
  flags: SafetyFlag[];
  athleteProfile: { body: Body | null; objectives: { key: string; label: string; p: number }[]; fat: 'high' | 'moderate' | 'lean' | null; eventWeeks: number | null };
  trainingDemandMap: DemandMap;
  energyStrategy: { energy: Energy; phase: PhaseChoice } | null;
  macroStrategy: MacroPlan | null;
  carbCyclingStrategy: { days: MacroPlan['days']; shortfall: number[] } | null;
  periWorkoutStrategy: PeriPlan[];
  hydrationStrategy: HydrationPlan;
  supplementStrategy: { verdicts: SuppVerdict[] };
  mealStrategy: MealStrategy | null;
  gi: GiProfile;
  nextActions: string[];
  primaryAction: NextAction;
  actions: NextAction[];
  requiresUserInput: boolean;
  readyForPlan: boolean;
  traces: Trace[];
}

const toMin = (t: string | undefined) => { if (!t) return null; const m = /^(\d{1,2}):(\d{2})$/.exec(t); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const hhmm = (m: number) => { const v = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; };

export function conflictsOf(a: Answers, b: Body | null, d: DemandMap): Conflict[] {
  const out: Conflict[] = [];
  const p = (k: string) => rankedObjectives(a).find((o) => o.key === k)?.p ?? 0;
  const loss = p('fat_loss') >= 2 || (num(a, 'weightChangeKg') ?? 0) < 0;
  const block = bool(a, 'enduranceBlock') === true || str(a, 'eventType') === 'ultra';
  const res = (k: string) => typeof a[k] === 'string' && a[k] !== '';
  if (loss && block) out.push({ id: 'loss_vs_block', title: 'Slăbire și bloc intens de anduranță', tradeoff: 'Un deficit în blocul intens lasă sesiunile lungi fără combustibil și încetinește refacerea oaselor și a țesutului conjunctiv (pp. 238–239).', nutrition: 'Ori slăbești înainte și intri în bloc la greutatea țintă, ori ții greutatea pe toată durata blocului.', key: 'conflict.loss_vs_block', options: [['loss', 'Întâi slăbirea, terminată înaintea blocului'], ['block', 'Blocul are prioritate: fără deficit']], blocking: true, resolved: res('conflict.loss_vs_block') });
  if (p('hypertrophy') === 3 && (p('running') === 3 || p('aerobic') === 3)) out.push({ id: 'muscle_vs_running', title: 'Masă musculară maximă și alergare maximă', tradeoff: 'Masa în plus costă la alergare (wați pe kg), iar volumul mare de alergare limitează surplusul de refacere (pp. 192–194, 294–297).', nutrition: 'Surplus caloric pentru mușchi sau energie pentru volum de alergare la greutate stabilă: nu ambele la maximum deodată.', key: 'conflict.muscle_vs_running', options: [['muscle', 'Masa musculară întâi'], ['running', 'Alergarea întâi']], blocking: true, resolved: res('conflict.muscle_vs_running') });
  if (p('fat_loss') >= 2 && p('hypertrophy') === 3 && b && fatClass(b) !== 'high') out.push({ id: 'loss_vs_hypertrophy', title: 'Slăbire și hipertrofie maximă', tradeoff: 'Deficitul limitează creșterea musculară la cei deja slabi; recompoziția merge, dar mai încet.', nutrition: 'Un deficit mic (recompoziție) sau un surplus mic, nu amândouă.', key: 'conflict.loss_vs_hypertrophy', options: [['loss', 'Slăbirea întâi'], ['muscle', 'Mușchii întâi']], blocking: true, resolved: res('conflict.loss_vs_hypertrophy') });
  const primaries = rankedObjectives(a).filter((o) => o.p === 3);
  if (primaries.length > 2) out.push({ id: 'many_primaries', title: `${primaries.length} obiective principale`, tradeoff: 'Unele obiective lucrează unul împotriva altuia; maximizarea tuturor deodată duce la frustrare (p. 193).', nutrition: 'Planul are nevoie de unul care decide când două se ciocnesc.', key: 'conflict.primary', options: primaries.map((o): [string, string] => [o.key, OBJECTIVES.find((x) => x.key === o.key)?.label ?? o.key]), blocking: true, resolved: res('conflict.primary') });
  const meals = num(a, 'meals') ?? Number(str(a, 'meals') ?? 0);
  if (meals === 3 && (d.sessionsPerWeek >= 9 || d.doubleDays.length >= 2)) out.push({ id: 'meals_vs_frequency', title: 'Antrenament des, doar 3 mese', tradeoff: 'Cu multe sesiuni, refacerea începe în sesiune și cere mese aproape de fiecare (p. 298, p. 214).', nutrition: 'Patru mese, sau băutura din timpul efortului folosită mai mult.', key: null, options: [], blocking: false, resolved: true });
  const want = num(a, 'weightChangeKg'), weeks = num(a, 'timeframeWeeks'), kg = num(a, 'weightKg');
  if (want != null && want < 0 && weeks != null && kg != null && (-want / weeks / kg) * 100 > 1) out.push({ id: 'too_fast', title: 'Ținta de timp cere peste 1% pe săptămână', tradeoff: `${-want} kg în ${weeks} săptămâni înseamnă peste 1% din greutate pe săptămână, prea mult pentru a păstra performanța și mușchii.`, nutrition: 'Planul folosește un ritm sigur; data țintei se mută mai târziu.', key: null, options: [], blocking: false, resolved: true });
  if (b && b.kg >= 110 && (p('running') >= 2 || str(a, 'eventType') === 'ultra' || str(a, 'eventType') === 'marathon')) out.push({ id: 'size_vs_distance', title: 'Corp mare și distanțe lungi', tradeoff: 'La sportivii mari, absorbția nu crește cât cheltuiala; alimentarea în efort devine limita (pp. 291–293).', nutrition: 'Antrenament al stomacului și practică de alimentare la fiecare sesiune lungă.', key: null, options: [], blocking: false, resolved: true });
  return out;
}

export function mealStrategy(a: Answers, protein: number): MealStrategy {
  const n = Math.min(4, Math.max(3, num(a, 'meals') ?? Number(str(a, 'meals') ?? 4)));
  const wake = toMin(str(a, 'sleepTo')) ?? 7 * 60;
  const bed = toMin(str(a, 'sleepFrom')) ?? 23 * 60;
  const first = toMin(str(a, 'firstMeal')) ?? wake + 60;
  let end = (bed > wake ? bed : bed + 1440) - 120;
  if (end <= first) end = first + 600;
  const step = (end - first) / (n - 1);
  const times = Array.from({ length: n }, (_, i) => first + step * i);
  const train = toMin(str(a, 'trainTime'));
  let preIndex: number | null = null, postIndex: number | null = null;
  const notes: string[] = [];
  if (train != null) {
    const before = times.map((t, i) => ({ i, gap: train - t })).filter((x) => x.gap >= 60).sort((x, y) => x.gap - y.gap)[0];
    if (before) { preIndex = before.i; times[before.i] = Math.min(times[before.i], train - 120); }
    const after = times.findIndex((t) => t >= train + 60);
    if (after >= 0) postIndex = after;
    notes.push('Masa dinainte: carbohidrați, grăsimi puține, cu 2–3 ore înainte (p. 49, p. 59).');
    notes.push('Masa de după: proteine și carbohidrați; în zilele duble, masa completă vine înaintea celei de-a doua sesiuni (p. 214).');
  }
  return { meals: n, times: times.map(hhmm), preIndex, postIndex, proteinPerMeal: Math.round(protein / n), notes };
}

export function decide(x: DecisionInput): NutritionDecision {
  const a = x.answers;
  const traces: Trace[] = [];
  const comp = completeness(a, sessionQuestions(x.week).filter((q) => q.key.endsWith('.int') || q.key.endsWith('.imp')).map((q) => ({ ...q, critical: false })));
  const body = bodyOf(a);
  const flags = safetyFlags(a, x.supps, x.glp1);
  const eventWeeks = weeksUntil(str(a, 'eventDate'), x.today);
  const compDays = eventWeeks === 0 && str(a, 'eventDate') ? [((new Date(`${str(a, 'eventDate')}T12:00:00Z`).getUTCDay() + 6) % 7)] : [];
  const demand = analyzeWeek(x.week, a, body?.kg ?? num(a, 'weightKg') ?? 80, compDays);
  const conflicts = conflictsOf(a, body, demand);
  const gi = giProfile(a, x.gi);
  const hydration = hydrationPlan(a, demand.days.flatMap((d) => d.sessions), x.sweat);
  const fish = num(a, 'fishPerWeek') ?? null;
  const supp = supplementVerdicts(a, x.supps, demand, flags, fish);
  traces.push({ id: 'd01', text: `Profil completat ${comp.pct}%. ${comp.missingCritical.length ? `Lipsesc ${comp.missingCritical.length} răspunsuri critice.` : 'Toate răspunsurile critice există.'}`, data: comp.missingCritical.map((q) => q.label), rule: 'nimic critic nu se inventează', provenance: 'PERSONALIZED_RESULT' });
  const unresolved = conflicts.filter((c) => c.blocking && !c.resolved);
  traces.push({ id: 'd03', text: `Săptămâna: ${demand.sessionsPerWeek} sesiuni, ${Math.round(demand.weeklyMinutes / 60 * 10) / 10} ore, ${demand.doubleDays.length} zile duble. Clasele zilelor: ${demand.days.map((d) => DAY_CLASS_LABEL[d.cls].toLowerCase()).join(', ')}.`, data: ['HYBRID Sistemul 2', 'intensitatea și importanța fiecărei sesiuni'], rule: 'stresori LIHC / HILC / energie și lichide / psihologic', provenance: 'BOOK_DIRECT', kb: ['hyb-lihc', 'hyb-hilc', 'hyb-energetic', 'hyb-psych'] });
  for (const g of demand.shortGaps) traces.push({ id: `gap-${g.day}`, text: `${['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'][g.day]}: ${g.gapH} h între sesiuni, cartea cere cel puțin ${g.needH} h și o masă completă între ele.`, data: [`${g.gapH} h`], rule: '6–8 h după prag, 4–6 h după VT1 sub o oră', provenance: 'BOOK_DIRECT', kb: ['hyb-double'] });
  let energy: NutritionDecision['energyStrategy'] = null, macros: MacroPlan | null = null, meals: MealStrategy | null = null;
  const peri: PeriPlan[] = [];
  const safetyHold = flags.some((f) => f.id === 'pregnancy' || f.id === 'ed');
  if (body) {
    const e = energyOf(body, a, demand, x.measured);
    const phase = choosePhase(body, a, e, x.today, safetyHold);
    energy = { energy: e, phase };
    traces.push(...e.traces, ...phase.traces);
    traces.push({ id: 'ceiling', text: `Plafonul de aport susținut din carte (~2,5 × BMR = ${Math.round(e.bmr * 2.5)} kcal) e doar un reper pentru evenimente lungi, nu o țintă zilnică.`, data: [`BMR ${e.bmr}`], rule: 'plafon alimentar', provenance: 'BOOK_DIRECT', kb: ['sustained-ceiling'] });
    macros = buildWeek(body, demand, e, phase, x.adjustPct);
    traces.push(...macros.traces);
    if (macros.ea && macros.ea.some((v) => v < 30)) traces.push({ id: 'ea', text: `Energia disponibilă scade sub 30 kcal pe kg de masă slabă în ${macros.ea.filter((v) => v < 30).length} zile: risc de deficit energetic relativ.`, data: macros.ea.map(String), rule: '(calorii − antrenament) ÷ masa slabă', provenance: 'EVIDENCE_EXTENSION', source: 'Loucks 2011; IOC REDs 2023' });
    meals = mealStrategy(a, macros.protein);
    for (const d of demand.days) {
      const next = demand.days[(d.day + 1) % 7];
      for (const p of periBlocks(d.sessions, body.kg, body.refKg, gi, next?.critical ?? false)) { peri.push(p); traces.push(...p.traces.filter((t) => t.provenance !== 'BOOK_DIRECT')); }
    }
    traces.push({ id: 'peri', text: `Tabelul 7.1 aplicat pe ${peri.length} blocuri de antrenament pe săptămână; cantitățile intră în ținta zilei.`, data: [`${body.kg} kg`, `masa de referință ${Math.round(body.refKg)} kg`], rule: 'Tabelul 7.1, pe kg pe oră; sesiunile făcute una după alta se alimentează împreună', provenance: 'BOOK_DIRECT', kb: ['peri-table', 'peri-principle'] });
  }
  traces.push(...hydration.traces, ...supp.traces);
  const actions = nextActionsOf(x, comp.missingCritical.map((q) => ({ label: q.label, stage: q.stage })), unresolved, flags, gi, demand, hydration, body != null);
  const ready = body != null && comp.missingCritical.length === 0 && unresolved.length === 0 && energy?.phase.blocked !== true;
  return {
    profileCompleteness: comp.pct,
    missingInformation: comp.missingCritical.map((q) => q.label),
    priorityConflicts: conflicts.map((c) => c.title),
    conflicts,
    safetyFlags: flags.map((f) => f.text),
    flags,
    athleteProfile: { body, objectives: rankedObjectives(a).map((o) => ({ key: o.key, label: OBJECTIVES.find((q) => q.key === o.key)?.label ?? o.key, p: o.p })), fat: body ? fatClass(body) : null, eventWeeks },
    trainingDemandMap: demand,
    energyStrategy: energy,
    macroStrategy: macros,
    carbCyclingStrategy: macros ? { days: macros.days, shortfall: macros.shortfall } : null,
    periWorkoutStrategy: peri,
    hydrationStrategy: hydration,
    supplementStrategy: { verdicts: supp.verdicts },
    mealStrategy: meals,
    gi,
    nextActions: actions.map((x) => `${x.title}: ${x.reason}`),
    primaryAction: actions[0],
    actions,
    requiresUserInput: comp.missingCritical.length > 0 || unresolved.length > 0,
    readyForPlan: ready,
    traces,
  };
}

/** Every case that applies, the most urgent first; the first one is the primary next action. */
export function nextActionsOf(x: DecisionInput, missing: { label: string; stage: number }[], unresolved: Conflict[], flags: SafetyFlag[], gi: GiProfile, d: DemandMap, h: HydrationPlan, hasBody: boolean): NextAction[] {
  const a = x.answers;
  const out: NextAction[] = [];
  if (flags.length && a['ack.safety'] !== true) out.push({ case: 'H', title: 'Verificare de siguranță', reason: `${flags.length === 1 ? 'Un semnal' : `${flags.length} semnale`} de siguranță: ce afectează nu mai e recomandat automat.`, steps: [...flags.map((f) => f.text), 'Discută cu medicul, apoi confirmă că ai citit.'], target: 'safety' });
  if (missing.length) out.push({ case: 'A', title: 'Profil incomplet', reason: `Mai e nevoie de: ${missing.slice(0, 3).map((m) => m.label.toLowerCase()).join(', ')}${missing.length > 3 ? '…' : ''}.`, steps: ['Răspunde doar la întrebarea următoare; restul e salvat.'], target: 'onboarding', stage: missing[0]?.stage });
  if (unresolved.length) out.push({ case: 'B', title: 'Obiective în conflict', reason: `${unresolved[0]?.title}: ${unresolved[0]?.tradeoff}`, steps: ['Alege ce are prioritate când cele două se ciocnesc.', 'Planul construiește apoi o progresie, nu le maximizează pe toate deodată.'], target: 'conflict' });
  if (gi.problems) out.push({ case: 'G', title: 'Probleme digestive', reason: 'Aportul din efort nu crește automat până nu se știe ce tolerezi.', steps: ['Notează fiecare alimentare din antrenament: aliment, grame, când, simptome, scor.', 'Folosește doar alimentele din lista „tolerate".'], target: 'gi' });
  if (x.signal?.declining || a['perfTrend'] === 'declining') out.push({ case: 'I', title: 'Performanța scade', reason: 'Înainte de orice schimbare se verifică energia, carbohidrații din zilele grele, încărcarea și refacerea.', steps: ['Compară caloriile mâncate cu ținta în ultimele 2 săptămâni.', 'Verifică dacă zilele cu sesiuni critice și-au atins carbohidrații.', 'Notează somnul și oboseala zilnic o săptămână.'], target: 'review' });
  if (!hasBody) return out.length ? out : [{ case: 'A', title: 'Profil incomplet', reason: 'Lipsesc datele corporale.', steps: [], target: 'onboarding', stage: 0 }];
  if (num(a, 'curKcal') == null && !x.measured?.usable) out.push({ case: 'C', title: 'Aportul tău e necunoscut', reason: 'Necesarul e o estimare provizorie; nimic nu l-a verificat încă.', steps: ['Notează tot ce mănânci 14 zile (jurnalul din Azi).', 'Cântărește-te dimineața, de cel puțin 4 ori pe săptămână.', 'După 14 zile, motorul calibrează necesarul pe datele tale.'], target: 'log' });
  const longOrHot = d.days.some((x) => x.sessions.some((s) => s.min >= 60)) || h.heat;
  if (!h.measured && longOrHot) out.push({ case: 'F', title: 'Rata de transpirație necunoscută', reason: 'Hidratarea e provizorie, la volumele din carte; fără date reale nu se adaugă nimic peste.', steps: h.measurementSteps, target: 'sweat' });
  const long = d.days.flatMap((x) => x.sessions).filter((s) => s.min >= 90 && s.discipline !== 'strength' && s.discipline !== 'mobility');
  if (long.length) { const pp = practiceProtocol(gi, 60); out.push({ case: 'E', title: 'Practică de alimentare în sesiunile lungi', reason: `${long.length} sesiuni de peste 90 de minute: stomacul se antrenează ca mușchii (pp. 292–293).`, steps: pp.steps, target: 'gi' }); }
  if (d.sessionsPerWeek >= 8 || d.doubleDays.length >= 2) out.push({ case: 'D', title: 'Frecvență mare de antrenament', reason: `${d.sessionsPerWeek} sesiuni și ${d.doubleDays.length} zile duble: alimentarea se planifică pe săptămână, cu atenție la zilele duble.`, steps: ['În zilele duble: masă completă și lichide între sesiuni.', 'Carbohidrații din jurul primei sesiuni pregătesc a doua.'], target: 'week' });
  if (!out.length || x.signal?.onTrack) out.push({ case: 'J', title: 'Progres bun', reason: 'Datele arată că strategia merge: rămâne cum e.', steps: ['Continuă planul.', 'Check-in-ul săptămânal verifică din nou.'], target: 'plan' });
  return out;
}

export const phaseName = (d: NutritionDecision) => (d.energyStrategy ? PHASE_LABEL[d.energyStrategy.phase.phase] : '—');
