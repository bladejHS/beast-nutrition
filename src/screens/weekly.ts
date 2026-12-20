/* The weekly check-in of "Fat Loss Forever" (ch. 9–11), run by the app (2026-12-20). The user asked for the plan to
   follow by itself, so a decision the book would act on is applied once a week, logged in the plan's adjustments and
   offered back with an undo. Everything that is a judgement call (going to reverse, ending a reverse) stays a button.

   What it does on its own:
   - a step of the ladder (−5, −10, −15% of carbs and fat; protein never moves), a +5% when the loss runs over 1% two
     weeks in a row, the reverse and maintenance steps of review.ts;
   - on the first day of a diet break, maintenance measured again from the user's data (ch. 9), when there is enough. */
import { ctx, esc, n0 } from '../app.ts';
import { deficitFactor, isBreakWeek, kcalFloor, predictedMaintenance, shiftCarbsFat, type Plan } from '../logic/calc.ts';
import { addDays, finishedWeeks, maintenanceFromData, mondayOf, review, type Review } from '../logic/review.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { dayFuel, freshFuel, latestKg } from './state.ts';
import { FREE_MEAL_KCAL } from '../logic/evidence.ts';

/** Ch. 11: maintenance from what was eaten and what the scale did, over the last finished weeks (≥3 weeks, ≥14 logged days). */
export function dataMaintenance(): number | null {
  const s = ctx.get();
  if (!s.profile) return null;
  const weeks = finishedWeeks(s.weights, ctx.today()).slice(-5);
  if (weeks.length < 3) return null;
  const first = weeks[0]!, last = weeks.at(-1)!;
  const span = (Date.parse(last.start) - Date.parse(first.start)) / (7 * 864e5);
  if (!(span > 0)) return null;
  let sum = 0, n = 0;
  for (let i = 0; i < span * 7 + 7; i++) {
    const k = totals(dayMeals(s, addDays(first.start, i))).kcal;
    if (k > 0) { sum += k; n++; }
  }
  if (n < 14) return null;
  return maintenanceFromData(sum / n, (first.avg - last.avg) / span, deficitFactor({ ...s.profile, weightKg: latestKg() }));
}

/** The decision the book gives for the weeks behind us. */
export function weeklyReview(): Review | null {
  const s = ctx.get();
  if (!s.plan || !s.profile) return null;
  const predicted = predictedMaintenance({ ...s.profile, weightKg: latestKg() });
  // only whole weeks lived on this plan judge it: the weeks before belong to another target
  const from = mondayOf(addDays(s.plan.startDate, 6));
  const weeks = finishedWeeks(s.weights, ctx.today()).filter((w) => w.start >= from);
  return review(s.plan, weeks, s.checkins, predicted);
}

const appliedThisWeek = (plan: Plan, today: string) => plan.adjustments.some((a) => a.date >= mondayOf(today) && a.pct !== 0);

let ranFor = '';

/** Runs at most once a day (or again when `force`, after a check-in). True when it changed the plan and rendered. */
export function planAuto(force = false): boolean {
  const s = ctx.get();
  const today = ctx.today();
  if (!s.plan || !s.profile || (!force && ranFor === today)) return false;
  ranFor = today;
  const plan = s.plan;
  const before = { macros: plan.macros, maintenance: plan.maintenance, adjustments: plan.adjustments };
  const done: string[] = [];

  // ch. 9: each break is a chance to see where maintenance really is now
  const breakStarts = isBreakWeek(plan, today) && !isBreakWeek(plan, addDays(mondayOf(today), -1));
  if (breakStarts && !plan.adjustments.some((a) => a.date >= mondayOf(today) && a.note.startsWith('Pauză'))) {
    const m = dataMaintenance();
    if (m && Math.abs(m - plan.maintenance) >= 50) {
      plan.adjustments = [...plan.adjustments, { date: today, pct: 0, note: 'Pauză de dietă: mențineri din datele tale', from: plan.maintenance, to: m }];
      plan.maintenance = m;
      done.push(`mențineri recalculate la ${n0(m)} kcal pentru pauză`);
    }
  }

  const r = weeklyReview();
  if (r?.level === 'act' && r.pct != null && !appliedThisWeek(plan, today)) {
    const next = shiftCarbsFat(plan.macros, r.pct);
    // the floor is the app's, not the book's: below it, the book's own answer is a break or a reverse, not a deeper cut
    if (!(plan.phase === 'cut' && r.pct < 0 && next.kcal < kcalFloor(s.profile.sex))) {
      plan.adjustments = [...plan.adjustments, { date: today, pct: r.pct, note: r.note ?? r.title, from: plan.macros.kcal, to: next.kcal }];
      plan.macros = next;
      if (plan.phase !== 'cut') plan.maintenance = next.kcal;
      done.push(`${r.pct > 0 ? '+' : '−'}${Math.abs(r.pct)}% la carbohidrați și grăsimi, ținta e ${n0(next.kcal)} kcal`);
    }
  }
  if (!done.length) return false;
  s.fuel.sig = '';
  freshFuel(); ctx.commit(); ctx.render();
  ctx.toast(`Check-in-ul săptămânii: ${done.join('; ')}.`, () => {
    Object.assign(plan, before);
    s.fuel.sig = '';
    freshFuel(); ctx.commit(); ctx.render();
  });
  return true;
}

/** Ch. 10: an overeating is paid back over the next days, never with a fast. Shown the day after one. */
function overeatLine(): string {
  const s = ctx.get();
  const y = addDays(ctx.today(), -1);
  const eaten = totals(dayMeals(s, y)).kcal;
  if (!eaten) return '';
  const over = eaten - dayFuel(y).kcal;
  if (over < 300) return '';
  const two = Math.round(over / 2 / 10) * 10, five = Math.round(over / 5 / 10) * 10;
  return `<p class="hint">Ieri ai mâncat cu ${n0(over)} kcal peste țintă. Le poți scădea în zilele următoare din carbohidrați și grăsimi: ${n0(two)} kcal pe zi 2 zile sau ${n0(five)} kcal pe zi 5 zile. Sau o socotești o zi cu calorii mari. Nu sări peste mese și nu ține post ca să compensezi.</p><p class="hint">Data viitoare, dacă știi dinainte: o masă liberă planificată, de ${n0(FREE_MEAL_KCAL[0])}–${n0(FREE_MEAL_KCAL[1])} kcal, scoasă din celelalte zile ale săptămânii, ține dieta mai bine decât una neplanificată. Cei care și-au planificat-o au renunțat de peste două ori mai rar.</p>`;
}

/** The week's decision, for Azi (compact) and for the check-in view. */
export function weeklyCard(compact = true): string {
  const s = ctx.get();
  if (!s.plan) return '';
  const today = ctx.today();
  const r = weeklyReview();
  const applied = s.plan.adjustments.filter((a) => a.date >= mondayOf(today)).at(-1);
  const rebuilt = s.rebuilt && s.rebuilt >= addDays(today, -14)
    ? '<p class="coach">Planul a fost refăcut după <i>Fat Loss Forever</i>: calorii, proteine și ritm din carte. Verifică datele în Plan → Schimbă datele și planul.</p>' : '';
  const over = overeatLine();
  if (compact && !r?.suggestReverse && !r?.suggestMaintain && !applied && !over && !rebuilt) return '';
  const head = applied
    ? `<p>Aplicat pe ${esc(new Date(`${applied.date}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' }))}: ${esc(applied.note)}, ${n0(applied.from)} → ${n0(applied.to)} kcal.</p>`
    : '';
  const body = r ? `<p>${esc(r.body.replace(/(\d)\.(\d)/g, '$1,$2'))}</p>` : '';
  const btn = r?.suggestReverse ? '<button class="primary wide" data-phase="reverse">Treci la reverse diet</button>'
    : r?.suggestMaintain ? '<button class="primary wide" data-phase="maintain">Treci la menținere</button>' : '';
  const level = applied ? 'act' : r?.level ?? 'wait';
  return `<section class="card review ${level}"><h2>${esc(r?.title ?? 'Check-in săptămânal')}</h2>${rebuilt}${head}${body}${btn}${over}
    ${compact ? '' : '<p class="hint">Decizia vine din media săptămânilor încheiate, nu dintr-o singură cântărire. Ce cere cartea se aplică singur, o dată pe săptămână, cu opțiunea de a anula. Proteina nu scade niciodată. Te încadrezi dacă fiecare macro e la ±5% de țintă.</p>'}</section>`;
}
