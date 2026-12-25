/* "La tine": the user's own numbers next to the section of the book they come from, by chapter and section. Plain
   text, one line each; nothing when a section has no number of its own. */
import { ctx, de, n0, n1, signed } from '../app.ts';
import { estimateBf } from '../logic/auto.ts';
import { ABS, burnSplit, weightAtBf } from '../logic/bodynumbers.ts';
import { activityFactor, bmrMifflin, fiberFor, GAIN, kcalFloor, planName, predictedMaintenance, refeedKcal, type Plan, type Profile } from '../logic/calc.ts';
import { exactCarbs, PRE_MEAL } from '../logic/carbs.ts';
import { finishedWeeks } from '../logic/review.ts';
import { BAND, fatRange } from '../logic/target.ts';
import { weeklyChange } from '../logic/scenario.ts';
import type { Intra } from '../logic/timing.ts';
import { waterTarget } from '../logic/wellness.ts';
import { fishDaysOf, portionsOn } from './goals.ts';
import { scenarioNow } from './reports.ts';
import { dayFuel, latestKg, sessionsOn, timingFor, trainingTime } from './state.ts';
import { trendNow } from './show.ts';
import { dataSeen } from './weekly.ts';

const num = (v: number, digits = 1) => v.toLocaleString('ro-RO', { maximumFractionDigits: digits });
const kcal = (v: number) => `${n0(v)} kcal`;

interface Me { plan: Plan; profile: Profile; kg: number; bf: number; ref: number; today: string }

function me(): Me | null {
  const s = ctx.get();
  if (!s.plan || !s.profile) return null;
  const kg = latestKg();
  return { plan: s.plan, profile: { ...s.profile, weightKg: kg }, kg, bf: s.plan.origin ? estimateBf(s.plan.origin, kg) : s.profile.bf, ref: s.plan.proteinKg ?? kg, today: ctx.today() };
}

const directions = ({ plan, kg }: Me): string[] => {
  const m = plan.maintenance;
  return [
    `Direcția ta acum: ${planName(plan).toLowerCase()}, ${kcal(plan.macros.kcal)} pe zi, la o menținere de ${kcal(m)}.`,
    `Slăbire ${n0(m * 0.8)}–${kcal(m * 0.9)}, masă curată ${n0(m * 1.05)}–${kcal(m * 1.1)} (+${num((kg * 0.5) / 100)}–${num(kg / 100)} kg pe lună), masă standard ${n0(m * 1.1)}–${kcal(m * 1.2)}.`,
  ];
};
const duringText = (i: Intra): string => (i.level === 'advised' ? `Ajută ${i.gLow}–${i.gHigh} g de carbohidrați pe oră, luați treptat.`
  : i.level === 'optional' ? `Opțional, cel mult ${i.total} g de carbohidrați în timpul lui.` : 'Nu ai nevoie de carbohidrați în timpul lui: ajunge apa.');
const range = ({ today }: Me): string[] => { const t = dayFuel(today); return [`Azi ești la țintă între ${n0(t.kcal - BAND.kcal)} și ${kcal(t.kcal + BAND.kcal)}, cu cel puțin ${n0(t.p - BAND.p)} g de proteine.`]; };

const LINES: Record<string, (x: Me) => string[]> = {
  '14.0': (x) => {
    const seen = dataSeen().maintenance, total = seen ?? x.plan.maintenance;
    const b = burnSplit(total, bmrMifflin(x.profile), x.plan.macros);
    return [`Arzi în jur de ${kcal(total)} pe zi, ${seen ? 'din datele tale' : 'din formulă'}: ${kcal(b.bmr)} metabolismul bazal, ${kcal(b.tef)} digestia, ${kcal(b.move)} mișcarea, cu tot cu antrenamente.`];
  },
  '14.1': () => {
    const days = Object.entries(ctx.get().weights).sort(([a], [b]) => a.localeCompare(b)).slice(-15);
    const jumps = days.slice(1).map(([, v], i) => Math.abs(v - (days[i]?.[1] ?? v)));
    return jumps.length > 3 ? [`La ultimele ${days.length} ${de(days.length)}cântăriri, cel mai mare salt de la una la alta a fost de ${num(Math.max(...jumps))} kg. Grăsimea nu se mișcă atât de repede: e apă.`] : [];
  },
  '14.2': (x) => {
    const m = x.plan.adjustments.filter((a) => a.note.startsWith('Mențineri')).at(-1);
    return m ? [`Menținerea ta a trecut de la ${kcal(m.from)} la ${kcal(m.to)}, măsurată din datele tale.`] : [`Menținerea de acum: ${kcal(x.plan.maintenance)}. Se măsoară din nou la fiecare patru săptămâni.`];
  },
  '14.3': (x) => [`Din cele ${n0(x.plan.macros.p)} g de proteine pe zi, corpul cheltuie cam ${kcal(x.plan.macros.p * 4 * 0.25)} doar ca să le digere.`],
  '14.4': (x) => {
    const [lo, hi] = x.profile.age < 40 && activityFactor(x.profile) >= 1.5 ? [37, 40] : [31, 33];
    const high = x.bf >= (x.profile.sex === 'm' ? 25 : 32);
    return [`La ${num(x.kg)} kg ar da ${n0(x.kg * lo)}–${kcal(x.kg * hi)}.${high ? ' Prea mult pentru tine: cu multă grăsime, socoteala pe kilogram exagerează. Formula de mai jos și cântarul sunt mai aproape.' : ''}`];
  },
  '14.5': ({ profile: p }) => [
    `10 × ${num(p.weightKg)} + 6,25 × ${num(p.heightCm)} − 5 × ${p.age} ${p.sex === 'm' ? '+ 5' : '− 161'} = ${kcal(bmrMifflin(p))} metabolism bazal.`,
    `Înmulțit cu ${num(activityFactor(p), 2)}: menținerea prezisă e ${kcal(predictedMaintenance(p))}${p.slow ? ', cu capătul de jos al multiplicatorului' : ''}.`,
  ],
  '14.6': (x) => {
    const d = dataSeen();
    return d.odd != null ? [`Din ce ai notat ar ieși ${kcal(d.odd)}, ceea ce nu se poate: în jurnal lipsesc mese sau sunt cantități greșite. Planul folosește ${kcal(x.plan.maintenance)}.`] : d.maintenance ? [`Din ce ai notat și din cântar, menținerea ta e ${kcal(d.maintenance)}. Planul folosește ${kcal(x.plan.maintenance)}.`] : [`Măsurarea pornește la 3 săptămâni încheiate cu cântăriri și 14 zile de mâncare notată. Ai ${d.weeks} și ${d.days}.`];
  },
  '14.7': directions,
  '14.8': (x) => {
    const at = (n: 1 | 2) => refeedKcal(x.plan.macros.kcal, x.plan.maintenance, n, kcalFloor(x.profile.sex));
    if (x.plan.phase !== 'cut') return ['Nu ești în deficit, deci nu ai nevoie de zile de refeed.'];
    return [`Cu media ta de ${kcal(x.plan.macros.kcal)}: una pe săptămână înseamnă ${n0(at(1).off)} × 6 și ${n0(at(1).on)} × 1; două înseamnă ${n0(at(2).off)} × 5 și ${n0(at(2).on)} × 2.`];
  },
  '14.9': (x) => {
    const [lo, hi] = x.plan.phase === 'cut' ? [1.8, 2.7] : [1.6, 2.2];
    return [`${num(lo)}–${num(hi)} g × ${num(x.ref)} kg${x.ref < x.kg ? ' (greutatea țintă, nu cea de pe cântar)' : ''} = ${n0(lo * x.ref)}–${n0(hi * x.ref)} g pe zi. Planul tău: ${n0(x.plan.macros.p)} g.`];
  },
  '14.10': (x) => { const [lo, hi] = fatRange(x.plan.macros.kcal); return [`20–35% din ${kcal(x.plan.macros.kcal)} înseamnă ${lo}–${hi} g. Planul tău: ${n0(x.plan.macros.f)} g.`]; },
  '14.11': (x) => [`Ce rămâne după proteine și grăsimi: ${n0(exactCarbs(x.plan.macros))} g pe zi, în medie.`],
  '14.12': (x) => { const f = fiberFor(exactCarbs(x.plan.macros)); return [`La carbohidrații tăi: ${f.fiberMin === f.fiberMax ? f.fiberMin : `${f.fiberMin}–${f.fiberMax}`} g de fibre pe zi.`]; },
  '14.13': range,
  '14.14': () => [ctx.get().track === 'none' ? 'Mergi acum fără numărat: regulile și bifa zilei sunt pe Acasă.' : 'Acum urmărești cifrele. Modul fără numărat se pornește din Setări.'],
  '14.15': (x) => [`Reperul din aplicație: ${n1(waterTarget(x.kg, ctx.get().waterMlKg) / 1000)} l pe zi. Setea rămâne regula.`],
  '14.17': (x) => { const fish = fishDaysOf(x.today); return [`Azi: ${num(portionsOn(x.today))} porții de fructe și legume din 5. Pește gras săptămâna asta: ${fish === 1 ? 'o dată' : fish ? `de ${fish} ori` : 'încă deloc'}.`]; },
  '14.18': (x) => { const n = Math.min(4, ctx.get().fuel.prefs.meals); return [`Ai ${n} mese pe zi, cu câte ${n0(x.plan.macros.p / n)} g de proteine.`]; },
  '14.19': (x) => {
    const start = trainingTime(x.today), pre = timingFor(x.today).pre;
    const c = `${n0(PRE_MEAL.carbs[0] * x.ref)}–${n0(PRE_MEAL.carbs[1] * x.ref)} g de carbohidrați, cel puțin ${n0(PRE_MEAL.protein * x.ref)} g de proteine și sub ${PRE_MEAL.fatMax} g de grăsimi`;
    return [`Pentru tine: ${c}.`, ...(pre ? [`Azi: masa de la ${pre.mealTime}, antrenamentul la ${start}, cu ${pre.c} g de carbohidrați, ${pre.p} g de proteine și ${pre.f} g de grăsimi.`] : [])];
  },
  '14.20': (x) => { const min = sessionsOn(x.today).reduce((a, s) => a + s.min, 0); return min ? [`Azi ai ${min} ${min % 100 > 0 && min % 100 < 20 ? 'minute' : 'de minute'} planificate. ${duringText(timingFor(x.today).intra)}`] : []; },
  '14.21': (x) => { const post = timingFor(x.today).post; return [`Pentru tine: ${n0(0.3 * x.ref)}–${n0(0.4 * x.ref)} g de proteine.${post ? ` Azi, masa de după e la ${post.mealTime}, cu ${post.p} g.` : ''}`]; },
  '3.2': directions,
  '3.5': (x) => [`Azi: ${num(portionsOn(x.today))} din 5 porții de legume și fructe. Toate obiectivele zilei sunt pe Acasă.`],
  '3.8': (x) => {
    const rate = weeklyChange(finishedWeeks(ctx.get().weights, x.today));
    const g = x.plan.gain ? GAIN[x.plan.gain].month : null;
    const want = x.plan.phase === 'cut' ? `La tine, 0,5–1% înseamnă ${num(x.kg * 0.005)}–${num(x.kg * 0.01)} kg pe săptămână.` : g ? `La tine, ${num(g[0])}–${num(g[1])}% înseamnă ${num((x.kg * g[0]) / 100)}–${num((x.kg * g[1]) / 100)} kg pe lună.` : 'Greutatea ar trebui să stea pe loc.';
    return [want, ...(rate == null ? [] : [`Ultimele săptămâni încheiate: ${signed(rate, 2)}% pe săptămână.`])];
  },
  '3.9': () => { const v = scenarioNow(); return v.scenario ? [`Scenariul tău acum: ${v.scenario.n}, ${v.scenario.title.toLowerCase()}.`] : ['Scenariul tău apare după două săptămâni de cântăriri și un check-in cu forța notată.']; },
  '3.10': () => { const c = Object.entries(ctx.get().checkins).sort(([a], [b]) => a.localeCompare(b)).flatMap(([, v]) => (v.waist ? [v.waist] : [])); const now = c.at(-1), before = c.at(-2); return now == null ? [] : [`Talia ta: ${num(now)} cm${before == null ? '' : now === before ? ', la fel ca la măsurarea dinainte' : `, ${signed(now - before)} cm față de măsurarea dinainte`}.`]; },
  '3.11': (x) => { const t = trendNow(); return t == null ? [] : [`Cântarul zice ${num(x.kg)} kg, tendința ${num(t)} kg. Pe a doua se bazează aplicația.`]; },
  '3.17': range,
  '5.14': (x) => {
    const a = ABS[x.profile.sex], hint = weightAtBf(x.kg, x.bf, a.hint), clear = weightAtBf(x.kg, x.bf, a.clear);
    return [`Estimat, ai ${num(x.bf)}% grăsime. ${hint == null ? 'Abdomenul ar trebui să se ghicească deja' : `Se ghicește pe la ${n0(hint)} kg`}${clear == null ? '.' : `, iar clar se vede pe la ${n0(clear)} kg.`}`];
  },
};

/** The lines of a section, or none. */
export function mineFor(chapter: number, section: number): string[] {
  const x = me(), line = LINES[`${chapter}.${section}`];
  return x && line ? line(x) : [];
}
