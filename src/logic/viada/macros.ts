/* MacroCalculator and CarbCyclingEngine (2026-12-11).
   Protein: inside the book's range (0.8–2.5 g/kg, rounded up but not excessive, pp. 57–58), scaled on the reference
   mass so a heavy athlete with a lot of fat does not get protein for the fat. The exact coefficients are outside
   evidence. Carbohydrate follows the day's work: the book says low glycogen costs strength too (p. 53), so strength
   days are never "low carb" by default. Fat keeps a floor. The week is planned as a whole: calories move from easy days
   to the days with critical sessions and to the day before one, and the weekly total stays the phase's. */
import { EXT, type Trace } from './kb.ts';
import { DAY_CLASS_LABEL, type DayClass, type DemandMap } from './demand.ts';
import type { Energy, NutritionPhase, PhaseChoice } from './energy.ts';
import type { Body } from './profile.ts';

export interface DayMacros { day: number; cls: DayClass; kcal: number; p: number; c: number; f: number; fiber: number; carbFloor: number; protected: boolean; prefuel: boolean; why: string[] }

export interface MacroPlan {
  protein: number;
  fat: number;
  fatFloor: number;
  days: DayMacros[];
  weeklyKcal: number;
  avg: { kcal: number; p: number; c: number; f: number; fiber: number };
  /** Days whose carbohydrate floor could not be reached inside the week's calories. */
  shortfall: number[];
  /** Energy availability per day, kcal per kg of lean mass, when lean mass is known. */
  ea: number[] | null;
  traces: Trace[];
}

/** g/kg of the reference mass a day of each class should not go under (outside evidence: Burke 2011, Thomas 2016). */
export const CARB_FLOOR: Record<DayClass, number> = { rest: 2, recovery: 2.5, strength: 3, li_endurance: 3.5, hi_endurance: 5, double: 5, long_endurance: 6, competition: 7 };

export function proteinFor(b: Body, phase: NutritionPhase): { g: number; trace: Trace } {
  const cut = phase === 'CUT';
  let perKg: number, base: string;
  if (b.refKind === 'ffm') { perKg = cut ? 2.4 : 2.0; base = 'masa slabă'; }
  else if (b.refKind === 'adjusted') { perKg = cut ? 1.8 : 1.6; base = 'greutatea ajustată'; }
  else { perKg = cut ? 2.0 : 1.8; base = 'greutatea corporală'; }
  const raw = perKg * b.refKg;
  // the book's range on body weight: never over 2.5 g/kg, never under 1.4 g/kg of the reference mass
  const g = Math.round(Math.min(Math.max(raw, 1.4 * b.refKg), 2.5 * b.kg) / 5) * 5;
  return {
    g,
    trace: {
      id: 'protein', text: `Proteine ${g} g pe zi: ${String(perKg).replace('.', ',')} g pe kg de ${base} (${Math.round(b.refKg)} kg), adică ${(g / b.kg).toFixed(1).replace('.', ',')} g pe kg de greutate.`,
      data: [`${base}: ${Math.round(b.refKg)} kg`, cut ? 'deficit: necesar mai mare pentru păstrarea mușchilor' : 'fără deficit'],
      rule: 'intervalul din carte 0,8–2,5 g/kg; coeficientul din studii; nu se înmulțește cu grăsimea', provenance: 'EVIDENCE_EXTENSION', source: EXT.protein, kb: ['protein-amount', 'protein-energy'],
    },
  };
}

export function buildWeek(b: Body, demand: DemandMap, e: Energy, phase: PhaseChoice, adjustPct = 0): MacroPlan {
  const traces: Trace[] = [];
  const pr = proteinFor(b, phase.phase);
  traces.push(pr.trace);
  const floorKcal = b.sex === 'm' ? 1500 : 1200;
  // the phase's delta, shaped per day in proportion to each day's expenditure: critical days carry 0.8 of their
  // share, easy days 1.25, and the week's total stays the phase's (no single day absorbs the whole deficit)
  const shape = demand.days.map((d, i) => e.tdee[i] * (phase.dailyDelta < 0 ? (d.critical ? 0.8 : d.cls === 'rest' || d.cls === 'recovery' ? 1.25 : 1) : 1));
  const shapeSum = shape.reduce((t, x) => t + x, 0);
  const weekDelta = phase.dailyDelta * 7;
  let kcal = demand.days.map((_, i) => e.tdee[i] + (weekDelta * shape[i]) / shapeSum);
  if (adjustPct) kcal = kcal.map((k) => k * (1 + adjustPct / 100));
  kcal = kcal.map((k) => Math.max(floorKcal, k));
  const weeklyKcal = Math.round(kcal.reduce((t, x) => t + x, 0));
  const avgKcal = weeklyKcal / 7;
  const fatFloor = Math.round(Math.max(0.6 * b.refKg, (avgKcal * 0.2) / 9) / 5) * 5;
  const fat = Math.max(fatFloor, Math.round((avgKcal * 0.25) / 9 / 5) * 5);
  traces.push({ id: 'fat', text: `Grăsimi ${fat} g pe zi (~25% din calorii), cu limita de jos ${fatFloor} g. Aceleași în fiecare zi, ca mesele să rămână simple; carbohidrații se mișcă.`, data: [`calorii medii ${Math.round(avgKcal)}`], rule: 'grăsimi 20–35% din calorii, minimum 0,6 g/kg; aproape de antrenament grăsimi puține', provenance: 'EVIDENCE_EXTENSION', source: EXT.fat, kb: ['fat-digestion', 'fat-essential'] });
  const cutting = phase.phase === 'CUT';
  const floors = demand.days.map((d) => Math.round(CARB_FLOOR[d.cls] * b.refKg * (cutting && !d.critical ? 0.75 : 1)));
  const carbsOf = (k: number, f: number) => Math.round((k - pr.g * 4 - f * 9) / 4);
  const fatOn = demand.days.map(() => fat);
  // move calories, inside the week, onto protected days that are under their carb floor: easy days give first
  const protectedDay = demand.days.map((d) => d.critical || d.cls === 'competition' || d.cls === 'long_endurance');
  const prefuel = demand.days.map((_, i) => { const next = demand.days[(i + 1) % 7]; return next.critical && (next.cls === 'hi_endurance' || next.cls === 'double' || next.cls === 'long_endurance' || next.cls === 'competition') && !demand.days[i].critical; });
  const need = (i: number) => Math.max(0, floors[i] - carbsOf(kcal[i], fatOn[i])) * 4;
  const spare = (i: number) => Math.max(0, carbsOf(kcal[i], fatOn[i]) - floors[i]) * 4;
  const givers = demand.days.map((_, i) => i).filter((i) => !protectedDay[i]).sort((x, y) => spare(y) - spare(x));
  for (const i of demand.days.map((_, i) => i).filter((i) => protectedDay[i] || prefuel[i])) {
    let want = need(i);
    if (prefuel[i] && !protectedDay[i]) want = Math.max(want, Math.round(e.tdee[i] * 0.05));
    for (const g of givers) {
      if (want <= 0) break;
      if (g === i) continue;
      const give = Math.min(want, spare(g), Math.max(0, kcal[g] - floorKcal));
      if (give <= 0) continue;
      kcal[g] = kcal[g] - give; kcal[i] = kcal[i] + give; want -= give;
    }
  }
  // a day still under its floor lowers its fat to the floor before giving up
  for (let i = 0; i < 7; i++) if (carbsOf(kcal[i], fatOn[i]) < floors[i]) fatOn[i] = fatFloor;
  const days: DayMacros[] = demand.days.map((d, i) => {
    const k = Math.round(kcal[i]), f = fatOn[i];
    const c = Math.max(0, carbsOf(k, f));
    const why = [d.why];
    if (protectedDay[i]) why.push('are o sesiune critică: primește calorii de la zilele ușoare');
    if (prefuel[i]) why.push(`mâine e ${DAY_CLASS_LABEL[demand.days[(i + 1) % 7].cls].toLowerCase()} cu o sesiune critică: glicogenul se umple de azi`);
    if (c < floors[i]) why.push(`sub pragul de ${floors[i]} g carbohidrați: săptămâna nu are calorii pentru el în faza aleasă`);
    return { day: i, cls: d.cls, kcal: pr.g * 4 + c * 4 + f * 9, p: pr.g, c, f, fiber: Math.min(60, Math.round((k / 1000) * 14)), carbFloor: floors[i], protected: protectedDay[i], prefuel: prefuel[i], why };
  });
  const shortfall = days.filter((d) => d.c < d.carbFloor).map((d) => d.day);
  traces.push({ id: 'carbs', text: `Carbohidrații urmează munca zilei: de la ${Math.min(...days.map((d) => d.c))} g la ${Math.max(...days.map((d) => d.c))} g. Zilele cu sesiuni critice și cele dinaintea lor primesc calorii de la zilele ușoare; totalul săptămânii rămâne al fazei.`, data: demand.days.map((d) => `${['Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ', 'Du'][d.day]}: ${DAY_CLASS_LABEL[d.cls]}`), rule: 'prag pe clasă de zi (g/kg masă de referință); ×0,75 în deficit pentru zilele necritice', provenance: 'VIADA_DERIVED', kb: ['carb-strength', 'hyb-critical', 'peri-principle'], source: EXT.carbs });
  if (shortfall.length) traces.push({ id: 'carb-shortfall', text: `${shortfall.length} zile rămân sub pragul de carbohidrați. Opțiuni: deficit mai mic sau mai puțin volum în acele zile.`, data: shortfall.map((i) => DAY_CLASS_LABEL[days[i].cls]), rule: 'pragul nu se forțează peste caloriile săptămânii', provenance: 'PERSONALIZED_RESULT' });
  const ffm = b.ffm;
  const ea = ffm != null ? days.map((d, i) => Math.round((d.kcal - demand.days[i].kcal) / ffm)) : null;
  const avg = { kcal: Math.round(days.reduce((t, d) => t + d.kcal, 0) / 7), p: pr.g, c: Math.round(days.reduce((t, d) => t + d.c, 0) / 7), f: Math.round(days.reduce((t, d) => t + d.f, 0) / 7), fiber: Math.round(days.reduce((t, d) => t + d.fiber, 0) / 7) };
  traces.push({ id: 'fiber', text: `Fibre ~${avg.fiber} g pe zi.`, data: [`calorii medii ${avg.kcal}`], rule: '14 g la 1000 kcal, cel mult 60 g', provenance: 'EVIDENCE_EXTENSION', source: EXT.fiber });
  return { protein: pr.g, fat, fatFloor, days, weeklyKcal: days.reduce((t, d) => t + d.kcal, 0), avg, shortfall, ea, traces };
}
