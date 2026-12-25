/* The day told back in the evening (2026-12-24, the user: "la final de zi, pe baza cărții, să zică ce a fost bine, ce nu a
   mers, ce recomandări are"). The judging is in logic/dayreview.ts. Under a line that speaks of an amount runs a thin
   bar, as far as the day got, with a mark where the book's amount stands; what to do next is set like a menu. On Acasă it
   comes by itself once the day is eaten; a day behind has it in a sheet. */
import { ctx, dayLong, de, esc, n0, nowMinutes } from '../app.ts';
import { DEXTRIN } from '../logic/foods.ts';
import { drinksIn, reviewDay, type Aim, type DayFacts, type DayReview, type Say, type Source } from '../logic/dayreview.ts';
import { ateOilyFish, runOf } from '../logic/habits.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { dayBase, onClock } from '../logic/shift.ts';
import { dayMeals, totals, type Entry } from '../logic/store.ts';
import { CARB_LABEL } from '../logic/training.ts';
import { waterTarget } from '../logic/wellness.ts';
import { bookOpen } from './book.ts';
import { waterOn } from './fuel.ts';
import { fishDaysOf, portionsOn } from './goals.ts';
import { ic } from './icons.ts';
import { still, whenSeen } from './motion.ts';
import { listRow, lvl, meter, sect } from './parts.ts';
import { isPerfect } from './show.ts';
import { dayFuel, dayRating, dextrinDay, fuelWeek, latestKg, mealSlots, pantry, sessionsOn, timingFor, training, trainingTime } from './state.ts';

// ---- when a day can be told
/** Never before nine in the evening while a meal is still open, and two hours after the last one was due. */
const EVENING = 21 * 60, SETTLE = 120;

/** Minutes since the day began, past 1440 once it is behind: a night shift eats its last meal after midnight. */
const clockOf = (d: string) => nowMinutes() + (Date.parse(ctx.today()) - Date.parse(d)) / 60_000;

/** So late that what is missing from the day stays missing. */
function over(d: string): boolean {
  const slots = mealSlots(d).times, base = dayBase(slots[0] ?? '08:00');
  const times = [...slots, ...(ctx.get().fuel.plan[d] ?? []).map((m) => m.time).filter(Boolean)];
  return clockOf(d) >= Math.max(EVENING, ...times.map((t) => onClock(t, base) + base + SETTLE));
}

const ateOn = (d: string) => dayMeals(ctx.get(), d).some((list) => list.length > 0);
/** Food in the journal, or something ticked by hand. */
function keptOn(d: string): boolean {
  const m = ctx.get().habits[d];
  return ateOn(d) || !!(m && (m.ok || m.fish || m.fv));
}

/** `eaten`: no meal of the day is left. An evening without a word says something only to somebody who keeps the journal. */
function due(d: string, eaten: boolean): boolean {
  const s = ctx.get();
  if ((eaten && ateOn(d)) || (s.track === 'none' && s.habits[d]?.ok === true)) return true;
  return over(d) && (keptOn(d) || Array.from({ length: 7 }, (_, i) => addDays(d, -1 - i)).some(keptOn));
}

// ---- the facts of a day
/** The days from `monday` up to `d` that the journal knows: how many went by, how many have food noted, what was eaten on
 *  those and what the plan gave them. A day before the first one ever noted was not missed. */
export function weekTo(d: string, monday = mondayOf(d)): DayFacts['week'] {
  const s = ctx.get(), first = Object.keys(s.days).filter(ateOn).sort()[0] ?? d;
  let gone = 0, logged = 0, eaten = 0, planned = 0;
  for (let x = monday; x <= d; x = addDays(x, 1)) {
    if (x < first) continue;
    gone++;
    const kcal = totals(dayMeals(s, x)).kcal;
    if (kcal > 0) { logged++; eaten += kcal; planned += dayFuel(x).kcal; }
  }
  return { gone, logged, eaten, planned };
}

/** What was eaten before the day's hard session and at the meal after it. Only once the session was really done, and
 *  without the drink taken during it. */
function around(d: string): Pick<DayFacts, 'before' | 'post'> {
  const t = timingFor(d), meals = dayMeals(ctx.get(), d);
  if (!dayRating(d).done.length) return { before: null, post: null };
  const grams = (list: Entry[]) => totals([list.filter((e) => !e.name.includes('intra-workout'))]);
  const base = dayBase(mealSlots(d).times[0] ?? '08:00'), at = (time: string) => onClock(time, base);
  const pre = t.pre && t.pre.gapMin <= 240 ? t.pre : null;
  const snacks = pre ? (ctx.get().fuel.plan[d] ?? []).filter((m) => m.snack && at(m.time) >= at(pre.mealTime) && at(m.time) <= at(t.start)).map((m) => m.id) : [];
  return {
    before: pre && grams([...new Set([...(meals[pre.slot] ?? []), ...meals.flat().filter((e) => e.from != null && snacks.includes(e.from))])]),
    post: t.post && grams(meals[t.post.slot] ?? []),
  };
}

/** The drink for training that the meals left room for, while the journal does not have it; null when the session was not
 *  done, because then nothing was drunk. */
function drinkLeft(d: string): { g: number; kcal: number } | null {
  const { on, dx } = dextrinDay(d);
  if (!on || !dx || (training().linked && !dayRating(d).done.length) || dayMeals(ctx.get(), d).flat().some((e) => e.name.startsWith(DEXTRIN.name))) return null;
  return { g: dx.g, kcal: Math.round((dx.g * DEXTRIN.kcal) / 100) };
}

/** A day by its name, seen from now. */
const named = (d: string) => (d === ctx.today() ? 'azi' : d === addDays(ctx.today(), 1) ? 'mâine' : dayLong(d).split(',')[0] ?? '');

/** The next hard session after a day; '' when the training is only an estimate or the day is long behind. */
function nextHard(d: string): string {
  if (!training().linked || addDays(d, 1) < ctx.today()) return '';
  const on = Array.from({ length: 7 }, (_, i) => addDays(d, i + 1)).find((x) => mealSlots(x).trainingMeal != null && sessionsOn(x).length > 0);
  return on ? `de ${named(on)}` : '';
}

function factsOf(d: string): DayFacts {
  const s = ctx.get(), today = ctx.today(), next = addDays(d, 1), meals = dayMeals(s, d), food = meals.flat(), kg = latestKg();
  return {
    date: d, closed: over(d), after: next > today ? 'mâine' : next === today ? 'azi' : '', track: s.track, cut: s.plan?.phase === 'cut', kept: s.habits[d]?.ok === true,
    target: dayFuel(d), sum: totals(meals), kg: s.plan?.proteinKg ?? kg, meals: mealSlots(next).times.length, coming: dayFuel(next),
    portions: food.length && !pantry.foods.length ? null : portionsOn(d), fish: { today: s.habits[d]?.fish === true || ateOilyFish(food), week: fishDaysOf(d) },
    drinks: drinksIn(food), water: { ml: waterOn(d), target: waterTarget(kg, s.waterMlKg) }, ...around(d), drink: drinkLeft(d)?.kcal ?? 0, training: nextHard(d),
    week: weekTo(d), weighed: Object.keys(s.weights).filter((x) => x > addDays(d, -7) && x <= d).length,
  };
}
const reviewOf = (d: string): DayReview => reviewDay(factsOf(d));

// ---- how it is told
/** Where the book's amount stands on a bar: past it there is still room, so that too much shows as well. */
const MARK = 0.72;

/** The page of the book, and the way to it once the book is open on this phone. */
function page([chapter, section, pages]: Source): string {
  const at = `p. ${pages.replace('-', '–')}`;
  return bookOpen() ? `<button class="pg" data-bk="ch:${chapter}:${section}" data-bk-from="azi" aria-label="Din carte, capitolul ${chapter}, ${at}">${at}</button>` : `<span class="pg">${at}</span>`;
}

function parts(d: string, r: DayReview): string {
  const part = (name: string, inner: string, cls = '') => `<div class="told-p${cls}"><h3>${name}</h3>${inner}</div>`;
  const lines = (list: Say[]) => `<ul>${list.map((x, k) => `<li style="--k:${k}"><b>${esc(x.fact)}</b>${x.meter ? meter(`told-${d}-${x.id}`, x.meter.level * MARK, x.meter.of, MARK) : ''}<p>${esc(x.rule)} ${page(x.from)}</p></li>`).join('')}</ul>`;
  // the only thing in the list that one tap can put right
  const sip = drinkLeft(d), take = (x: Aim) => (x.id === 'drink' && sip ? `<button class="lnk" data-dx="${sip.g}" data-d="${d}">Am băut-o</button>` : '');
  const aim = (x: Aim, k: number) => `<div class="dish" style="--k:${k}"><span><b>${esc(x.fact)}</b><small>${esc(x.rule)} ${page(x.from)}</small>${take(x)}</span>${x.value ? `<i class="dots" aria-hidden="true"></i><em>${esc(x.value)}</em>` : ''}</div>`;
  const gave = r.gave.length ? lines(r.gave) : r.clean ? '<p class="hint">Nimic de reparat.</p>' : '';
  return `${r.held.length ? part('Ce a fost bine', lines(r.held)) : ''}${gave ? part('Ce nu a mers', gave) : ''}${part('Recomandări', r.next.map(aim).join(''), ' recs')}`;
}
const source = (r: DayReview) => `<p class="hint told-s">Din jurnalul tău, după regulile din The Muscle Ladder.${[...r.held, ...r.gave].some((x) => x.meter) ? ' Liniuța de pe bare e ținta.' : ''}</p>`;

/** The last day whose review was on the screen: an evening missed is offered the next morning. */
const TOLD = 'bn:told';
const lastTold = (): string => { try { return localStorage.getItem(TOLD) ?? ''; } catch { return ''; } };
function markTold(d: string) { try { if (d > lastTold()) localStorage.setItem(TOLD, d); } catch { /* storage blocked: it is offered once more */ } }

/** How today was last drawn. */
let drawn = { d: '', eaten: false, on: false };
/** The day has become ready to be told since it was drawn: the app was left open. */
export const reviewTurned = (): boolean => drawn.d === ctx.today() && !drawn.on && due(drawn.d, drawn.eaten);

/** What tomorrow brings, and the way there. */
function tomorrow(d: string): string {
  const next = addDays(d, 1), t = dayFuel(next), demand = ctx.get().fuel.cycling ? fuelWeek(mondayOf(next)).days.find((x) => x.date === next)?.demand : undefined;
  const session = sessionsOn(next).length ? `, antrenament la ${trainingTime(next)}` : '';
  return `<div class="list">${listRow(`data-fzday="${next}"`, demand ? `Mâine, ${CARB_LABEL[demand]}` : 'Mâine', `${n0(t.kcal)} kcal, ${n0(t.c)} g de carbohidrați${session}`, demand ? lvl(demand) : '')}</div>`;
}

/** Today's review, under the top of Acasă; '' while the day still runs. */
export function reviewToday(eaten: boolean): string {
  const d = ctx.today(), on = due(d, eaten), first = on && !(drawn.on && drawn.d === d);
  drawn = { d, eaten, on };
  if (!on) return '';
  const r = reviewOf(d), run = isPerfect(d) ? runOf(d, isPerfect) : 0;
  // it has just come on a page already open: it draws itself as on a new one
  return `<section class="told${ctx.fresh || first ? ' in' : ''}" aria-label="Cum a fost ziua"${first && !ctx.fresh ? ' data-new' : ''}>${sect(esc(r.title), run > 1 ? `${run} ${de(run)}zile la rând` : '')}
    ${parts(d, r)}${tomorrow(d)}${source(r)}</section>`;
}

/** The way to the review of a day behind; on today, to yesterday's when nobody saw it. */
export function reviewRow(d: string): string {
  const today = ctx.today(), of = d === today ? addDays(today, -1) : d;
  if (of >= today || (d === today ? lastTold() >= of : !keptOn(of)) || !due(of, false)) return '';
  return `<div class="list told-r">${listRow(`data-az="told" data-d="${of}"`, d === today ? 'Cum a fost ieri' : 'Cum a fost ziua', reviewOf(of).title, ic('moon'))}</div>`;
}

export function openReview(d: string) {
  const r = reviewOf(d);
  ctx.open(`<h2>${esc(r.title)}</h2><p class="hint"><span class="cap">${esc(dayLong(d))}</span></p>${parts(d, r)}${source(r)}`, 'Cum a fost ziua');
  markTold(d);
}

/** The first thing to do next, in one breath. */
export function nextStep(): string {
  const a = reviewOf(ctx.today()).next[0];
  return a ? `${a.fact}${a.value ? `: ${a.value}` : ''}. ${a.rule}` : '';
}

/** Once Acasă is drawn: a review read in the evening is not offered again in the morning, and the one that has just come
 *  under a page read further down is brought into sight. */
export function reviewBind() {
  const told = document.querySelector<HTMLElement>('#app .told'), first = told?.querySelector('.told-p');
  if (!told || !first) return;
  const d = ctx.today();
  whenSeen(first, () => markTold(d));
  if (told.dataset['new'] != null && told.getBoundingClientRect().top < 0) told.scrollIntoView({ behavior: still() ? 'auto' : 'smooth' });
}
