/* Weekly check-in decisions, from the books (2026-12-06): Renaissance Diet 2.0 ch. 11 (weekly averages, act on 2–3 weeks,
   change = weight gap × 3500 kcal/lb, fat first when cutting, carbs first when adding; transitions between phases) and
   The Muscle & Strength Pyramid: Nutrition p. 196–201 (≥3 weigh-ins a week, ignore the first week of a cut, steps of
   at least 100 kcal, check logging before cutting). */
import { isBreakWeek, KCAL_PER_KG_TISSUE, RATE_MAX, type Plan } from './calc.ts';

export interface Week { start: string; avg: number; n: number }

export interface CheckIn {
  waist?: number; hips?: number; bf?: number;
  adherence?: number; energy?: number; strength?: number; hunger?: number; mood?: number; stress?: number; sleep?: number;
}

export interface Review {
  level: 'wait' | 'good' | 'watch' | 'act';
  title: string;
  body: string;
  /** Proposed change to carbs and fat, percent. */
  pct?: number;
  note?: string;
  suggestReverse?: boolean;
}

export const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const mondayOf = (date: string) => addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7));

/** Finished weeks with at least 3 weigh-ins (the book's minimum), oldest first. */
export function finishedWeeks(weights: Record<string, number>, today: string): Week[] {
  const map = new Map<string, number[]>();
  for (const [d, kg] of Object.entries(weights)) {
    const w = mondayOf(d);
    map.set(w, [...(map.get(w) ?? []), kg]);
  }
  const current = mondayOf(today);
  return [...map.entries()]
    .filter(([w, list]) => w < current && list.length >= 3)
    .map(([start, list]) => ({ start, n: list.length, avg: list.reduce((a, b) => a + b, 0) / list.length }))
    .sort((a, b) => a.start.localeCompare(b.start));
}

const consecutive = (a: Week, b: Week) => addDays(a.start, 7) === b.start;

/** Pyramid p. 200: the smallest change worth making, kcal a day (100–150 under 3000 kcal, 150–200 above). */
export const minStepKcal = (kcal: number) => (kcal >= 3000 ? 150 : 100);

/** The mean weekly change of the last two or three consecutive finished weeks (RP ch. 11), kg; negative when losing. */
export function trend(weeks: Week[]): { kg: number; weeks: number; from: Week; to: Week } | null {
  const run: Week[] = [];
  for (let i = weeks.length - 1; i >= 0 && run.length < 4; i--) {
    if (run.length && !consecutive(weeks[i]!, run[0]!)) break;
    run.unshift(weeks[i]!);
  }
  if (run.length < 2) return null;
  const from = run[0]!, to = run.at(-1)!;
  return { kg: (to.avg - from.avg) / (run.length - 1), weeks: run.length - 1, from, to };
}

/** kcal a day as a percentage of the carbohydrate + fat calories, the way shiftCarbsFat applies a change. */
const asPct = (plan: Plan, kcal: number) => {
  const cf = plan.macros.c * 4 + plan.macros.f * 9;
  return cf > 0 ? Math.round((kcal / cf) * 1000) / 10 : 0;
};
const kcalOf = (kgPerWeek: number) => Math.round((kgPerWeek * KCAL_PER_KG_TISSUE) / 7 / 10) * 10;

export function review(plan: Plan, weeks: Week[], checkins: Record<string, CheckIn>): Review {
  const wait: Review = {
    level: 'wait', title: 'Strângem date',
    body: 'Decizia vine din mediile săptămânale. Sunt necesare cel puțin două săptămâni încheiate la rând, fiecare cu cel puțin 3 cântăriri (Pyramid p. 196–197; Renaissance Diet cap. 11).',
  };
  // Pyramid p. 197: the first week of a fat-loss phase is water and glycogen, it is not counted
  const usable = plan.phase === 'cut' ? weeks.filter((w) => w.start >= addDays(mondayOf(plan.startDate), 7)) : weeks;
  const t = trend(usable);
  if (!t) return wait;
  const kg = t.from.avg;
  const changePct = (-t.kg / kg) * 100;
  const diff = `Media a trecut de la ${t.from.avg.toFixed(1)} la ${t.to.avg.toFixed(1)} kg în ${t.weeks} ${t.weeks === 1 ? 'săptămână' : 'săptămâni'} (${t.kg <= 0 ? '−' : '+'}${Math.abs(t.kg).toFixed(2)} kg pe săptămână).`;
  const step = minStepKcal(plan.macros.kcal);

  if (plan.phase === 'reverse') {
    // RP ch. 11, fat loss → maintenance: still losing → add the gap; gaining → hold until stable 3 weeks; stable → +20%
    // every 3–4 weeks until the estimate for the new weight.
    const gap = kcalOf(-t.kg);
    if (t.kg < 0 && gap >= step) return { level: 'act', title: 'Încă slăbești', body: `${diff} Adaug diferența: ${gap} kcal pe zi, din carbohidrați (Renaissance Diet cap. 11).`, pct: asPct(plan, gap), note: 'Revenire: încă scădere' };
    if (t.kg > 0 && kcalOf(t.kg) >= step) return { level: 'watch', title: 'Ținem caloriile', body: `${diff} Greutatea urcă: rămâi la aceleași cifre până stă pe loc 3 săptămâni (Renaissance Diet cap. 11).` };
    const last = plan.adjustments.at(-1)?.date ?? plan.startDate;
    if (addDays(last, 21) > t.to.start) return { level: 'good', title: 'Greutatea stă', body: `${diff} Următorul pas vine la 3–4 săptămâni de la ultimul.` };
    return { level: 'act', title: '+20% calorii', body: `${diff} Greutatea s-a menținut, deci urcă hrana cu ~20% (Renaissance Diet cap. 11), până ajungi la menținerea estimată pentru greutatea nouă.`, pct: asPct(plan, Math.round(plan.macros.kcal * 0.2)), note: 'Revenire: +20%' };
  }

  if (plan.phase === 'maintain') {
    // RP ch. 11: the average weekly change converted to calories and taken off (or added), after 2–3 weeks
    const gap = kcalOf(t.kg);
    if (Math.abs(gap) < step) return { level: 'good', title: 'Menținere stabilă', body: `${diff} Rămâi la aceleași cifre.` };
    return t.kg < 0
      ? { level: 'act', title: 'Slăbești fără să vrei', body: `${diff} Adaug ${-gap} kcal pe zi, întâi carbohidrați (Renaissance Diet cap. 11).`, pct: asPct(plan, -gap), note: 'Menținere: scădere nedorită' }
      : { level: 'act', title: 'Greutatea urcă', body: `${diff} Scad ${gap} kcal pe zi, întâi din grăsimi (Renaissance Diet cap. 11).`, pct: -asPct(plan, gap), note: 'Menținere: creștere nedorită' };
  }

  if (isBreakWeek(plan, t.to.start) || isBreakWeek(plan, t.from.start)) {
    return { level: 'wait', title: 'Pauză de dietă', body: `${diff} La menținere nu se ajustează nimic. Reevaluăm după două săptămâni normale de deficit.` };
  }
  const target = (kg * plan.ratePct) / 100;
  // too fast: over 1% a week (RP ch. 9, Pyramid p. 197) → add back what is over the target, carbohydrate first
  if (changePct > RATE_MAX) {
    const add = kcalOf(-t.kg - target);
    return { level: 'act', title: 'Mergi prea repede', body: `${diff} Peste 1% pe săptămână. Adaug ${add} kcal pe zi, din carbohidrați, ca să revii la ${plan.ratePct.toString().replace('.', ',')}% (Renaissance Diet cap. 9 și 11).`, pct: asPct(plan, add), note: 'Ritm peste 1% pe săptămână' };
  }
  const short = kcalOf(target + t.kg);
  if (short < step) return { level: 'good', title: 'Pe drumul bun', body: `${diff} Ținta e ${target.toFixed(2)} kg pe săptămână. Nu schimbi nimic.` };
  if (t.weeks < 2) return { level: 'watch', title: 'O săptămână mai lentă', body: `${diff} O singură săptămână nu e platou: Renaissance Diet cere 2–3 săptămâni de medii. Rămâi la plan.` };
  const scores = [checkins[t.from.start]?.adherence, checkins[t.to.start]?.adherence].filter((x): x is number => x != null);
  const adherence = scores.length ? scores.reduce((x, y) => x + y, 0) / scores.length : null;
  if (adherence != null && adherence < 8) {
    return { level: 'watch', title: 'Întâi aderența', body: `${diff} Ai notat aderența cu ${adherence.toFixed(1)} din 10. Pyramid p. 200: notarea greșită e de obicei cauza platoului — cântărește tot ce mănânci înainte să tai.` };
  }
  const waistA = checkins[t.from.start]?.waist, waistB = checkins[t.to.start]?.waist;
  if (waistA != null && waistB != null && waistB < waistA) {
    return { level: 'watch', title: 'Talia scade', body: `${diff} Cântarul stă, dar talia a scăzut cu ${(waistA - waistB).toFixed(1)} cm. Mai așteptăm o săptămână (Pyramid p. 191: măsurătorile completează cântarul).` };
  }
  const next = plan.macros.kcal - short;
  if (plan.floor != null && next < plan.floor) {
    return { level: 'act', suggestReverse: true, title: 'Spre menținere', body: `${diff} Ar trebui ${next} kcal, sub minimul din cărți (${plan.floor} kcal: proteine + grăsimi 0,5 g/kg + carbohidrați 1 g/kg, Pyramid p. 92). Urmează o fază de menținere (Renaissance Diet cap. 9).` };
  }
  return {
    level: 'act', title: 'Mai încet decât ținta',
    body: `${diff} Ținta e ${target.toFixed(2)} kg pe săptămână. Scad ${short} kcal pe zi: întâi din grăsimi până la minim, apoi din carbohidrați; proteina rămâne (Renaissance Diet cap. 11). Alternativa din Pyramid p. 129: o săptămână de pauză la menținere, apoi revii la aceleași calorii.`,
    pct: -asPct(plan, short), note: 'Sub ritmul țintă',
  };
}

/** Pyramid p. 49–51: maintenance from two weeks of intake and the weight change (3500 kcal/lb). */
export const maintenanceFromData = (avgIntake: number, weeklyLossKg: number, factor: number) => Math.round(avgIntake + weeklyLossKg * factor);
