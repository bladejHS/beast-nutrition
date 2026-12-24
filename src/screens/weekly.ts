/* The weekly check-in, run by the app (2026-12-23: on the Muscle Ladder engine, ch. 3 and 14: guess and check from
   two weeks of averages, 500 kcal a day per lb a week, refeed days instead of diet breaks). Each change is
   logged in the plan's adjustments and offered back with an undo. The rules are in logic/review.ts and logic/auto.ts:
   - the weekly decision: ±5% of carbs and fat, never protein;
   - the rate: picked from the body fat (or the goal's date), and the calories follow it;
   - maintenance measured again from the user's own data every 4 weeks and at the start of a break;
   - the breaks: every 6 weeks, or earlier when the check-in shows the diet wearing the user down;
   - the phase: out of the deficit at the goal or before the selection, a 4-week stop at maintenance when the deficit
     reaches the floor, and back into it after. */
import { ctx, dayLong, esc, n0 } from '../app.ts';
import { buildPlan, isBreakWeek, kcalFloor, MAX_RATE, shiftCarbsFat, surplusOf, type Phase, type Plan } from '../logic/calc.ts';
import { addDays, finishedWeeks, maintenanceFromData, mondayOf, review, type Review, type Week } from '../logic/review.ts';
import { AUTO_BREAKS, autoRate, autoRefeeds, estimateBf, HOLD_WEEKS, leanEnough, wornDown } from '../logic/auto.ts';
import { goalView, paceCap } from '../logic/goal.ts';
import { trendAlpha, weightTrend } from '../logic/trend.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { dayFuel, freshFuel, latestKg } from './state.ts';
import { FREE_MEAL_KCAL } from '../logic/evidence.ts';
import { checkinWeek } from './body.ts';
import { currentPace } from './extra.ts';
import { foldRow } from './parts.ts';

/** What the measuring needs: whole weeks with weigh-ins, and days with the food written down. */
export const DATA_WEEKS = 3, DATA_DAYS = 14;

/** Maintenance from what was eaten and what the scale did, over the last finished weeks, and how much data there is. */
export function dataSeen(): { weeks: number; days: number; maintenance: number | null } {
  const s = ctx.get();
  const weeks = finishedWeeks(s.weights, ctx.today()).slice(-5);
  const first = weeks[0], last = weeks.at(-1);
  if (!s.profile || !first || !last) return { weeks: 0, days: 0, maintenance: null };
  const span = (Date.parse(last.start) - Date.parse(first.start)) / (7 * 864e5);
  let sum = 0, days = 0;
  for (let i = 0; i < span * 7 + 7; i++) {
    const k = totals(dayMeals(s, addDays(first.start, i))).kcal;
    if (k > 0) { sum += k; days++; }
  }
  const ready = weeks.length >= DATA_WEEKS && span > 0 && days >= DATA_DAYS;
  return { weeks: weeks.length, days, maintenance: ready ? maintenanceFromData(sum / days, (first.avg - last.avg) / span) : null };
}

export const dataMaintenance = (): number | null => dataSeen().maintenance;

/** The decision for the weeks behind us. */
export function weeklyReview(): Review | null {
  const s = ctx.get();
  if (!s.plan || !s.profile) return null;
  // only whole weeks lived on this plan judge it: the weeks before belong to another target. A surplus is judged on a
  // month, so each step starts that month again
  const step = s.plan.gain ? s.plan.adjustments.filter((a) => a.pct !== 0).at(-1)?.date ?? '' : '';
  const from = mondayOf(addDays(step > s.plan.startDate ? step : s.plan.startDate, 6));
  const weeks = finishedWeeks(s.weights, ctx.today()).filter((w) => w.start >= from);
  return review(s.plan, weeks, s.checkins, overTarget(weeks));
}

/** By week, how far over the target the noted days were, %. A week with fewer than four of them says nothing. */
function overTarget(weeks: Week[]): Record<string, number> {
  const s = ctx.get(), out: Record<string, number> = {};
  for (const w of weeks.slice(-4)) {
    let eaten = 0, asked = 0, days = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(w.start, i), kcal = totals(dayMeals(s, d)).kcal;
      if (kcal > 0) { eaten += kcal; asked += dayFuel(d).kcal; days++; }
    }
    if (days >= 4 && asked > 0) out[w.start] = (eaten / asked - 1) * 100;
  }
  return out;
}

const appliedThisWeek = (plan: Plan, today: string) => plan.adjustments.some((a) => a.date >= mondayOf(today) && a.pct !== 0);

/** The rate the app wants now: the goal's date if it asks for one, otherwise one from the body fat. */
function wantedRate(plan: Plan, kg: number): number {
  const s = ctx.get();
  const p = currentPace();
  if (p) return p.pct;
  const bf = plan.origin ? estimateBf(plan.origin, kg) : s.profile!.bf;
  return Math.min(paceCap(s.goal ?? { kg: 0, by: '', from: 0 }, MAX_RATE), autoRate(s.profile!.sex, bf));
}

let ranFor = '';

/** Runs at most once a day (or again when `force`, after a check-in). True when it changed the plan and rendered. */
export function planAuto(force = false): boolean {
  const s = ctx.get();
  const today = ctx.today();
  if (!s.plan || !s.profile || (!force && ranFor === today)) return false;
  ranFor = today;
  const before = { plan: structuredClone(s.plan), goal: s.goal ? { ...s.goal } : null };
  const kg = latestKg();
  // the body fat follows the weight: a plan rebuilt on the starting percentage would count the lean mass too low
  const profile = { ...s.profile, weightKg: kg, bf: s.plan.origin ? estimateBf(s.plan.origin, kg) : s.profile.bf };
  const done: string[] = [];
  const trend = weightTrend(s.weights, trendAlpha(s.plan.phase)).at(-1)?.trend ?? kg;

  /** A new plan in `phase` from today, on the maintenance the data shows when there is one. */
  const rebuild = (phase: Phase, extra: Partial<Plan> = {}) => {
    const old = s.plan!;
    const maintenance = dataMaintenance() ?? old.maintenance;
    s.plan = { ...buildPlan(profile, { phase, startDate: today, ratePct: wantedRate(old, kg), maintenance, breaks: AUTO_BREAKS, goalKg: s.goal?.kg, ...(old.refeedPick == null ? {} : { refeedPick: old.refeedPick }) }), ...extra };
  };

  // the phase
  const v = s.goal ? goalView(s.goal, weightTrend(s.weights, trendAlpha(s.plan.phase)), s.plan.phase, today) : null;
  if (s.plan.phase === 'cut' && v && (v.state === 'reached' || v.state === 'stop')) {
    if (s.goal) s.goal.hold = Math.round(trend * 10) / 10;
    rebuild('maintain');
    done.push(v.state === 'reached' ? 'ai ajuns la țintă, treci la menținere' : 'se apropie selecția, treci la menținere');
  } else if (s.plan.phase === 'maintain' && s.plan.holdUntil && s.plan.holdUntil <= today) {
    const goalAhead = !s.goal || (v != null && v.state !== 'reached' && trend > s.goal.kg + 0.5);
    if (goalAhead && !leanEnough(profile.sex, s.plan.origin ? estimateBf(s.plan.origin, kg) : profile.bf)) {
      rebuild('cut');
      done.push('pauza lungă s-a încheiat, reîncepe slăbirea');
    } else {
      s.plan = { ...s.plan, holdUntil: undefined };
    }
  }
  const plan = s.plan;

  if (plan.phase === 'cut') {
    // the refeeds (Table 14.3): the week's average stays, only how it is spread changes
    const c = s.checkins[checkinWeek(today)];
    const bfNow = plan.origin ? estimateBf(plan.origin, kg) : profile.bf;
    const weeksIn = Math.floor((Date.parse(today) - Date.parse(plan.startDate)) / (7 * 864e5));
    const want = autoRefeeds(profile.sex, bfNow, weeksIn, !!wornDown(c));
    if (plan.refeedPick == null && want > (plan.refeeds ?? 0)) {
      plan.refeeds = want;
      plan.adjustments = [...plan.adjustments, { date: today, pct: 0, note: `Refeed: ${want} ${want === 1 ? 'zi' : 'zile'} pe săptămână`, from: plan.macros.kcal, to: plan.macros.kcal }];
      done.push(`${want === 1 ? 'o zi de refeed, duminica' : 'două zile de refeed, sâmbăta și duminica'}${wornDown(c) ? `, pentru ${wornDown(c)}` : ''}`);
    }
    // maintenance from the data: at the start of a break, and every 4 weeks; the steps it replaces go
    const breakStarts = isBreakWeek(plan, today) && !isBreakWeek(plan, addDays(mondayOf(today), -1));
    const due = !plan.measured || plan.measured <= addDays(today, -28);
    const m = (breakStarts || due) ? dataMaintenance() : null;
    if (m && Math.abs(m - plan.maintenance) >= 50 && !plan.adjustments.some((a) => a.date >= mondayOf(today) && a.note.startsWith('Mențineri'))) {
      const next = buildPlan(profile, { ...plan, maintenance: m, adjustments: [], measured: today, goalKg: s.goal?.kg });
      s.plan = { ...next, adjustments: [...plan.adjustments, { date: today, pct: 0, note: 'Mențineri din datele tale', from: plan.maintenance, to: m }] };
      s.plan.macros = next.macros;
      done.push(`mențineri măsurate la ${n0(m)} kcal`);
    } else if (m) {
      plan.measured = today;
    }
  }

  // the rate, and the calories that follow it
  const cur = s.plan;
  if (cur.phase === 'cut') {
    const want = Math.round(wantedRate(cur, kg) * 100) / 100;
    if (Math.abs(want - (cur.macroRate ?? cur.ratePct)) >= 0.05) {
      const next = buildPlan(profile, { ...cur, ratePct: want, goalKg: s.goal?.kg });
      const kept = cur.adjustments.filter((a) => a.date >= (cur.measured ?? cur.startDate)).reduce((mm, a) => shiftCarbsFat(mm, a.pct), next.macros);
      s.plan = { ...cur, ratePct: want, macroRate: want, carbShare: next.carbShare, macros: kept, adjustments: [...cur.adjustments, { date: today, pct: 0, note: `Ritm ${String(want).replace('.', ',')}% pe săptămână`, from: cur.macros.kcal, to: kept.kcal }] };
      done.push(`ritmul trece la ${String(want).replace('.', ',')}% pe săptămână, ținta e ${n0(kept.kcal)} kcal`);
    } else if (cur.ratePct !== want) {
      cur.ratePct = want;
    }
  }

  // the weekly decision
  const p2 = s.plan;
  const r = weeklyReview();
  if (r?.level === 'act' && r.pct != null && !appliedThisWeek(p2, today)) {
    const next = shiftCarbsFat(p2.macros, r.pct);
    if (p2.phase === 'cut' && r.pct < 0 && next.kcal < kcalFloor(profile.sex)) {
      // no room left above the floor: a stop at maintenance, then the cut again from the measured maintenance
      rebuild('maintain', { holdUntil: addDays(today, HOLD_WEEKS * 7) });
      done.push(`deficitul a ajuns la limita minimă: ${HOLD_WEEKS} săptămâni la mențineri, apoi reia slăbirea`);
    } else {
      p2.adjustments = [...p2.adjustments, { date: today, pct: r.pct, note: r.note ?? r.title, from: p2.macros.kcal, to: next.kcal }];
      p2.macros = next;
      if (p2.phase !== 'cut') p2.maintenance = Math.round(next.kcal / (1 + surplusOf(p2)));
      done.push(`${r.pct > 0 ? '+' : '−'}${Math.abs(r.pct)}% la carbohidrați și grăsimi, ținta e ${n0(next.kcal)} kcal`);
    }
  }
  if (!done.length) return false;
  s.profile = profile;
  s.fuel.sig = '';
  freshFuel(); ctx.commit(); ctx.render();
  const more = done.length - 1;
  ctx.toast(`Planul s-a ajustat singur: ${done[0] ?? ''}${more ? `, și încă ${more === 1 ? 'o schimbare' : `${more} schimbări`}. Le vezi în Planul meu` : ''}.`, () => {
    s.plan = before.plan; s.goal = before.goal;
    s.fuel.sig = '';
    freshFuel(); ctx.commit(); ctx.render();
  });
  return true;
}

/** The day after an overeating: no fasting to make up for it, the week's average decides; next time, plan it. */
function overeat(): { line: string; why: string } | null {
  const s = ctx.get();
  const y = addDays(ctx.today(), -1);
  const eaten = totals(dayMeals(s, y)).kcal;
  if (!eaten) return null;
  const over = eaten - dayFuel(y).kcal;
  if (over < 300) return null;
  return {
    line: `Ieri ai mâncat cu ${n0(over)} kcal peste țintă. Revii azi la plan, fără să sari peste mese sau să ții post: contează media săptămânii.`,
    why: `Data viitoare, planific-o: o masă liberă de ${n0(FREE_MEAL_KCAL[0])}–${n0(FREE_MEAL_KCAL[1])} kcal, scoasă din celelalte zile ale săptămânii, ține dieta mai bine decât una neplanificată. Cei care și-au planificat-o au renunțat de peste două ori mai rar.`,
  };
}

/** The week's decision in parts: what was changed, and why. */
function weekly() {
  const s = ctx.get();
  if (!s.plan) return null;
  const today = ctx.today();
  const r = weeklyReview();
  const applied = s.plan.adjustments.filter((a) => a.date >= mondayOf(today)).at(-1);
  const rebuilt = s.rebuilt && s.rebuilt >= addDays(today, -14)
    ? '<p class="coach">Planul merge acum pe motorul din The Muscle Ladder: deficit de 10–20% sub mențineri, proteine din Tabelul 14.4, fibre după carbohidrați și zile de refeed puse de aplicație. Totul se ajustează singur din media săptămânală.</p>' : '';
  const over = overeat();
  const day = applied ? dayLong(applied.date).replace(/^\S+ /, '') : '';
  const head = applied
    ? `<p>Aplicat pe ${esc(day)}: ${esc(applied.note.replace(/^[A-ZÎȘȚĂÂ](?=[a-zîșțăâ])/, (c) => c.toLowerCase()))}, ${Math.round(applied.from) === Math.round(applied.to) ? '' : `de la ${n0(applied.from)} la `}${n0(applied.to)} kcal.</p>`
    : '';
  const body = r ? `<p>${esc(r.body.replace(/(\d)\.(\d)/g, '$1,$2'))}</p>` : '';
  return {
    title: esc(r?.title ?? 'Check-in săptămânal'), news: !!(applied || over || rebuilt), over,
    what: `${rebuilt}${head}${over ? `<p${head ? ' class="hint"' : ''}>${over.line}</p>` : ''}`,
    why: `${body}${over ? `<p>${over.why}</p>` : ''}`,
    short: applied ? `Ținta medie e ${n0(applied.to)} kcal pe zi` : over ? 'Ieri ai trecut peste țintă' : 'Planul merge pe The Muscle Ladder',
  };
}

/** The week's decision on Acasă: a line that opens, on the weeks when there is something to say. */
export function weeklyFold(): string {
  const w = weekly();
  return w?.news ? foldRow('weekly', w.title, w.short, `${w.what}${w.why}`) : '';
}

/** The week's decision in the check-in view. */
export function weeklyCard(): string {
  const w = weekly();
  return w ? `<section class="card"><h2>${w.title}</h2>${w.what}${w.why}
    <p class="hint">Decizia vine din media săptămânilor încheiate, nu dintr-o singură cântărire, și se aplică singură, o dată pe săptămână, cu opțiunea de a anula. Tot singure vin ritmul, zilele de refeed și schimbarea fazei. Proteina nu scade niciodată.</p></section>` : '';
}
