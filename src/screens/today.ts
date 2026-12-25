/* Acasă: what is left, what kind of day this is, what comes next. Read in a hurry, often in a gym. */
import { dayBase, onClock } from '../logic/shift.ts';
import { foodArt } from './foodart.ts';
import { readinessLine } from './account.ts';
import { ctx, de, esc, n0, n1, nb, nowMinutes } from '../app.ts';
import type { DayTarget } from '../logic/calc.ts';
import { macros, type Meal } from '../logic/mealplan.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { dayMeals, entryFrom, totals } from '../logic/store.ts';
import { DEXTRIN } from '../logic/foods.ts';
import { dextrinHtml } from './carbmore.ts';
import { mealGoal } from '../logic/timing.ts';
import { nextMeal } from '../logic/today.ts';
import { CARB_LABEL, type Demand } from '../logic/training.ts';
import { fastChip } from './fast.ts';
import { eatPlanned, generateToday, menuComes, prepHtml, slotsIn, smaller, uneatPlanned } from './fuel.ts';
import { openAdd, scanInto } from './log.ts';
import { back, dish, foldRow, lvl, pcg, sect } from './parts.ts';
import { dayFuel, dextrinDay, fuelWeek, loadPantry, mealSlots, notice, pantry, sessionsOn, timingFor, training, trainingTime } from './state.ts';
import { openWeigh } from './weigh.ts';
import { glp1Card } from './glp1.ts';
import { chance, dateRo, segments, stopWeeks } from '../logic/goal.ts';
import { trendAlpha, weightTrend } from '../logic/trend.ts';
import { isPerfect, perfectCheck, perfectStreak, trophyShelf } from './show.ts';
import { chalTodayCard } from './challenge.ts';
import { openEntryEdit } from './entryedit.ts';
import { weeklyFold } from './weekly.ts';
import { nitrateTip, ruleOfDay } from '../logic/foodsci.ts';
import { daysAction, daysSheet, type DaySlot } from './days.ts';
import { dayAdvice, foodPage, mealsMenu, stepEntry, type Gym } from './meals.ts';
import { homeBar, homeHero, photoCards } from './home.ts';
import type { Bead } from './horizon.ts';
import { dayTiles } from './tiles.ts';
import { ic } from './icons.ts';
import { still } from './motion.ts';
import { goalsAction, goalsCard, rulesCard } from './goals.ts';
import { nextStep, openReview, reviewRow, reviewToday, weekTo } from './dayreview.ts';

let date = '';
let seen = '';
/** The meal the card shows when the user steps away from the next one (‹ ›); null follows the next meal. */
let pick: { date: string; i: number } | null = null;
/** Which way the meal card slides after ‹ ›, for one render. */
let slide = '';

export const currentDate = () => date || (date = ctx.today());

/** An app left open overnight: whoever was on today stays on today. True when the day has turned, so what the screen
 *  calls today is not today any more, whichever day it shows. */
export function followToday(): boolean {
  const now = ctx.today(), turned = !!seen && seen !== now;
  if (turned && date === seen) date = now;
  seen = now;
  return turned;
}

const demandOn = (d: string): Demand | null => {
  const s = ctx.get();
  return s.fuel.cycling ? fuelWeek(mondayOf(d)).days.find((x) => x.date === d)?.demand ?? null : null;
};

const kgs = (v: number) => n1(v).replace(/,0$/, '');

/** The road is a curve from the first weight down to the goal; a point of it by its share of the length. */
const CURVE = (() => {
  const at = (t: number): [number, number] => { const u = 1 - t; return [8 * u ** 3 + 3 * 130 * u * u * t + 3 * 190 * u * t * t + 342 * t ** 3, 22 * u ** 3 + 3 * 18 * u * u * t + 3 * 104 * u * t * t + 98 * t ** 3]; };
  const pts = Array.from({ length: 81 }, (_, i) => at(i / 80));
  const len = pts.reduce<number[]>((out, p, i) => { const q = pts[i - 1]; out.push(q ? (out[i - 1] ?? 0) + Math.hypot(p[0] - q[0], p[1] - q[1]) : 0); return out; }, []);
  const all = len.at(-1) ?? 1;
  return { d: 'M8 22C130 18 190 104 342 98', point: (f: number): [number, number] => pts[Math.max(0, len.findIndex((l) => l >= f * all - 1e-6))] ?? [342, 98] };
})();

/**
 * The road to the final weight (2026-11-15, the user: the kilos to the goal cut into segments, and the chance of
 * getting there by the date): what is behind is a drawn line, what is ahead is still dots.
 */
function road(): string {
  const s = ctx.get();
  const g = s.goal, plan = s.plan;
  const today = ctx.today();
  if (!plan) return '';
  if (!g) {
    return `<section class="road">${sect('Drumul până la țintă')}<p>Alege greutatea la care te oprești și data: aplicația îți arată drumul pe segmente și șansele de a ajunge la timp.</p><button class="ghost wide" data-tab="corp">Setează ținta</button></section>`;
  }
  const points = weightTrend(s.weights, trendAlpha(plan.phase));
  const now = points.at(-1)?.trend ?? g.from;
  const segs = segments(g, now);
  const total = g.from - g.kg;
  const p = total > 0 ? Math.max(0, Math.min(1, (g.from - now) / total)) : 1;
  const ch = chance(g, points, plan.phase === 'cut' ? (now * plan.ratePct) / 100 : 0, today);
  const cur = segs.find((x) => x.done < 1), nth = cur ? segs.indexOf(cur) + 1 : segs.length;
  const left = Math.max(0, now - g.kg);
  const [mx, my] = CURVE.point(p);
  const gates = segs.slice(0, -1).map((x, i) => { const [gx, gy] = CURVE.point((i + 1) / segs.length); return `<circle class="${x.done >= 1 ? 'on' : ''}" cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="3.5"/>`; }).join('');
  const side = p < 0.12 ? 'start' : p > 0.88 ? 'end' : 'middle';
  return `<section class="road">${sect(`Drumul până la ${kgs(g.kg)} kg`)}
    ${ch.pct == null || !ch.deadline ? '<p class="hint">Pune și data, în Rapoarte, și îți spun ce șanse ai să ajungi la timp.</p>' : `<p class="big"><b><span data-count="road-pct" data-to="${ch.pct}">${ch.pct}</span>%</b>șanse până pe ${esc(dateRo(ch.deadline))}</p>`}
    <svg viewBox="0 0 350 134" role="img" aria-label="${nth - (cur ? 1 : 0)} din ${segs.length} segmente gata, ești la ${kgs(now)} kg">
      <path class="ahead" d="${CURVE.d}"/><path class="gone" d="${CURVE.d}" pathLength="1" style="--p:${p.toFixed(4)}"/>${gates}<circle class="goal" cx="342" cy="98" r="5"/>
      <g class="me"><circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="8"/><text x="${mx.toFixed(1)}" y="${(my - 17).toFixed(1)}" text-anchor="${side}">${kgs(now)}</text></g>
      <text class="end" x="8" y="48">${kgs(g.from)}</text><text class="end" x="346" y="124" text-anchor="end">${kgs(g.kg)}</text></svg>
    <p>${cur ? `Segmentul ${nth} din ${segs.length}: mai ai ${nb(kgs(Math.max(0, now - cur.to)), 'kg')} până la ${nb(kgs(cur.to), 'kg')} și ${nb(kgs(left), 'kg')} până la țintă.` : `Ai ajuns la ${kgs(g.kg)} kg. Toate cele ${segs.length} segmente sunt gata.`}</p>
    ${ch.pct == null || ch.need == null || !ch.deadline || ch.at == null ? '' : `<div class="folds">${foldRow('road', 'De unde vin șansele', '', `<p class="hint">Slăbești ${n1(ch.pace)} kg pe săptămână. Ținta cere ${n1(ch.need)} kg pe săptămână până pe ${esc(dateRo(ch.deadline))}${stopWeeks(g) ? `, când se oprește deficitul (cu ${stopWeeks(g)} săptămâni înaintea selecției)` : ''}. La ritmul de acum ajungi atunci în jur de ${kgs(ch.at)} kg.</p>`)}</div>`}
  </section>`;
}

/** The day before the one on the screen, as it is called today. */
const before = (d: string) => (d === ctx.today() ? 'de ieri' : d === addDays(ctx.today(), 1) ? 'de azi' : 'din ziua dinainte');

/** The class of the day, in the corner of the sky. A tap opens the day. */
const dayKind = (d: string, t: DayTarget): string => { const demand = demandOn(d); return demand ? `${lvl(demand)}<span>${CARB_LABEL[demand]}</span>` : `<span>${esc(t.label)}</span>`; };

/** The training of the day, for its knot between the meals. */
function gymOf(d: string): Gym | null {
  const tm = timingFor(d);
  return tm.hasSession ? { time: tm.start, end: tm.end, min: tm.minutes, names: sessionsOn(d, training()).map((x) => x.name) } : null;
}

interface Slot { key: string; i: number; time: string; title: string; dish: string; tag: string; goal: ReturnType<typeof mealGoal> | null; meal: Meal | null; mi: number }

/** The day's meals: the planned ones in their slots, and the slots nothing is planned for, with their targets. */
function slotsOf(d: string, t: DayTarget): Slot[] {
  const s = ctx.get();
  const sl = mealSlots(d);
  const n = sl.times.length;
  const plan = s.fuel.plan[d] ?? [], at = slotsIn(d, plan);
  const goal = (i: number) => (i < n ? mealGoal(t, n, i, sl.shares, sl.fatShares) : null);
  // a planned meal shows what is on its plate, which is not always its even part of the day
  const plate = (m: Meal, i: number) => (pantry.foods.length && m.items.length ? macros(m.items, pantry.map) : goal(i));
  const rows: Slot[] = plan.map((m, mi) => { const i = at[mi] ?? mi; return { key: m.id, i, time: m.time || sl.times[i] || '', title: '', dish: m.name, tag: [m.work ? 'La muncă' : '', m.tag].filter(Boolean).join(', '), goal: plate(m, i), meal: m, mi }; });
  sl.times.forEach((time, i) => { if (!at.includes(i)) rows.push({ key: `s${i}`, i, time, title: '', dish: '', tag: sl.tags[i] ?? '', goal: goal(i), meal: null, mi: -1 }); });
  // Food logged in a slot the day no longer shows must not disappear.
  dayMeals(s, d).forEach((list, i) => { if (list.length && !rows.some((r) => r.i === i)) rows.push({ key: `s${i}`, i, time: sl.times[i] ?? rows.at(-1)?.time ?? '', title: '', dish: '', tag: '', goal: null, meal: null, mi: -1 }); });
  const base = sl.times[0] ? dayBase(sl.times[0]) : 0;
  rows.sort((a, b) => onClock(a.time, base) - onClock(b.time, base));
  // 2026-11-28, the user: a day with a menu still reads Masa 1, Masa 2, Masa 3, Masa 4, in the order of the clock; the
  // dish goes under it, with its tag
  let k = 0;
  for (const r of rows) r.title = r.meal?.snack ? 'Gustare' : `Masa ${++k}`;
  return rows;
}

/** The meal in the sheet: the next one, or the one the user stepped to. An eaten planned meal can be taken back out. */
function nextCard(d: string, slots: Slot[], shown: number | null, next: number | null): string {
  const s = ctx.get();
  const slot = shown == null ? null : slots[shown] ?? null;
  const dir = slide; slide = '';
  const at = shown ?? slots.length;
  const top = (title: string, sub: string) => `<div class="nx-h"><button class="ib" data-az="mprev" aria-label="Masa anterioară" ${at > 0 ? '' : 'disabled'}>${ic('back')}</button><p><b>${title}</b><small>${sub}</small></p><button class="ib" data-az="mnext" aria-label="Masa următoare" ${shown != null && shown < slots.length - 1 ? '' : 'disabled'}>${ic('next')}</button></div>`;
  if (!slot) {
    const tomorrow = addDays(d, 1);
    const f = dayFuel(tomorrow), dem = demandOn(tomorrow);
    return `<div class="nx">${top('Ziua e completă', 'Nu mai urmează nicio masă')}<p>Mâine ai ${dem ? `o zi ${CARB_LABEL[dem]}: ` : ''}${nb(n0(f.kcal), 'kcal')} și ${nb(n0(f.c), 'g')} de carbohidrați.</p><button class="ghost wide" data-fzday="${tomorrow}">Vezi ziua de mâine</button></div>`;
  }
  const m = slot.meal, g = slot.goal;
  const logged = (dayMeals(s, d)[slot.i]?.length ?? 0) > 0 || !!m?.done;
  const title = shown === next ? 'Urmează' : logged ? 'Mâncat' : next == null || at < next ? 'Mai devreme' : 'Mai târziu';
  const acts = m && !m.done
    ? `<button class="primary" data-az="eat" data-m="${slot.mi}">Am mâncat</button><button class="ghost" data-add="${slot.i}">Altceva</button>`
    : m?.done
      ? `<button class="ghost" data-az="uneat" data-m="${slot.mi}">Scoate din jurnal</button><button class="ghost" data-add="${slot.i}">Adaugă încă ceva</button>`
      : `<button class="primary" data-add="${slot.i}">${logged ? 'Adaugă încă ceva' : 'Adaugă mâncare'}</button>${s.fuel.plan[d]?.length || menuComes(d) ? '' : '<button class="ghost" data-az="gen">Fă meniul zilei</button>'}`;
  return `<div class="nx">${top(title, `${esc(slot.title)}, ${esc(slot.time)}`)}
    <div class="nx-b ${dir}">${m ? `${foodArt(m.name, m.items.map((it) => pantry.map.get(it.foodId)?.name ?? ''), 'big')}<h3 class="course">${esc(m.name)}</h3>` : ''}
    ${g ? `<p class="nx-g">${nb(n0(g.kcal), 'kcal')}${pcg(g)}</p>` : ''}${slot.tag ? `<p class="hint">${esc(slot.tag)}</p>` : ''}${m && smaller(d, m) ? '<p class="hint">Porție mai mică: azi ai mâncat peste plan.</p>' : ''}
    ${m && pantry.foods.length ? `${m.items.map((it) => dish(esc(pantry.map.get(it.foodId)?.name ?? ''), '', nb(n0(it.g), 'g'))).join('')}${m.done ? '' : `<button class="lnk" data-az="prep" data-m="${slot.mi}">Cum o prepari</button>`}` : ''}</div>
    <div class="btns">${acts}</div>${shown !== next && next != null ? '<button class="lnk back" data-az="mnow">Înapoi la ce urmează</button>' : ''}</div>`;
}

/** The food review's tip for the day: the nitrate dose before a hard session, otherwise the day's rule. */
function foodTip(d: string) {
  const tip = nitrateTip(demandOn(d), trainingTime(d)) ?? ruleOfDay(d);
  return foldRow('tip', esc(tip.title), 'Sfatul zilei', `<p>${esc(tip.body)}</p>`);
}

/** The drink of the training, closed: whether it is on today and how much. */
function drinkFold(d: string): string {
  const tm = timingFor(d), { on, dx } = dextrinDay(d);
  if (!ctx.get().fuel.intra || !tm.hasSession || !dx) return '';
  return foldRow('dx', 'Dextrină la antrenament', on ? `${dx.g} g în ${n0(dx.ml)} ml apă` : 'Oprită azi', dextrinHtml(d, true));
}

/** The mean of this week's finished days against what the plan gave them. Today counts once its review is out (`told`),
 *  never half done. */
function weekRow(d: string, told: boolean): string {
  if (d !== ctx.today()) return '';
  const bank = weekTo(told ? d : addDays(d, -1), mondayOf(d));
  return bank.logged ? `<div class="row"><span><b>Media săptămânii</b><small>${bank.logged} ${bank.logged === 1 ? 'zi încheiată' : 'zile încheiate'}, ținta ${nb(n0(bank.planned / bank.logged), 'kcal')}</small></span><em>${nb(n0(bank.eaten / bank.logged), 'kcal')}</em></div>` : '';
}

/** The day in the bar on top, once the big number has left the screen. */
export const todayBar = (): string => { const d = currentDate(); return homeBar(dayFuel(d), totals(dayMeals(ctx.get(), d))); };

export function todayHtml() {
  const s = ctx.get();
  const d = currentDate();
  const today = ctx.today();
  const t = dayFuel(d);
  const journal = dayMeals(s, d);
  const sum = totals(journal);
  const slots = slotsOf(d, t);
  const logged = slots.map((x) => journal[x.i]!.length > 0 || !!x.meal?.done);
  const idx = d === today ? nextMeal(logged, slots.map((x) => x.time), nowMinutes()) : -1;
  const next = idx != null && idx >= 0 ? slots[idx]! : null;
  if (s.fuel.plan[d]?.length && !pantry.foods.length) void loadPantry().then(() => ctx.render()).catch(() => { /* the meals still show, without their foods */ });
  const yesterday = dayMeals(s, addDays(d, -1)).flat().length > 0;
  const note = notice.text;
  notice.text = '';
  const addTo = next?.i ?? slots.find((x) => !journal[x.i]!.length)?.i ?? 0;
  perfectCheck(d, sum, t);
  // the entrance plays once per visit (ctx.fresh), never when an action redraws the screen
  const perfect = d === today && s.track !== 'none' && isPerfect(d);
  const streak = perfect ? perfectStreak() : 0;
  const menu: DaySlot[] = slots.map((x) => ({ key: x.key, i: x.i, time: x.time, title: x.title, tag: x.dish, goal: x.goal, mealDone: !!x.meal?.done, mi: x.mi, planned: x.meal ? x.meal.items.flatMap((it) => { const food = pantry.map.get(it.foodId); return food ? [{ name: food.name, g: it.g }] : []; }) : [], less: !!x.meal && smaller(d, x.meal) }));
  const beads: Bead[] = slots.map((x, i) => ({ i, time: x.time, title: x.title, state: logged[i] ? 'eaten' : i === idx ? 'next' : 'later' }));
  const now = d === today, told = now ? reviewToday(idx == null) : '';
  return `${now ? '' : back('Azi', 'data-az="today"')}
  ${homeHero(d, t, sum, { addTo, weighed: s.weights[d] ?? null, kind: dayKind(d, t), meals: beads })}
  ${perfect && !told ? `<p class="perfd">${ic('check')}<b>Macro perfect</b>${streak > 1 ? `<span>${streak} ${de(streak)}zile la rând</span>` : ''}</p>` : ''}
  ${note ? `<p class="updated">${esc(note)}</p>` : ''}
  ${now && !told ? reviewRow(d) : ''}
  ${rulesCard(d)}
  ${told}
  ${mealsMenu(d, menu, idx != null && idx >= 0 ? idx : null, gymOf(d), !s.fuel.plan[d]?.length && !menuComes(d))}
  ${now ? '' : reviewRow(d)}
  ${yesterday && d >= today && !journal.flat().length ? `<button class="lnk copy" data-az="copy">Copiază mesele ${before(d)}</button>` : ''}
  ${fastChip(d)}
  ${d <= today ? `${dayTiles(d)}${goalsCard(d, t)}` : ''}
  ${factsOf(d, !!told)}
  ${now ? `${photoCards(t, sum, addTo)}${road()}${trophyShelf()}` : ''}`;
}

/** What else is worth knowing about the day, each in one line that opens. What asks for an answer stands open before it,
 *  under its own title. */
function factsOf(d: string, told: boolean): string {
  const now = d === ctx.today();
  const prefuel = ctx.get().fuel.cycling && fuelWeek(mondayOf(d)).days.find((x) => x.date === d)?.prefuel;
  return `${now ? `${glp1Card(d)}${chalTodayCard()}` : ''}
  ${sect(now ? 'De știut azi' : 'De știut')}
  ${prefuel ? `<p class="hint">${now ? 'Mâine e o zi High carb, așa că azi ai ceva mai mulți carbohidrați.' : 'Urmează o zi High carb, așa că ziua asta are ceva mai mulți carbohidrați.'}</p>` : ''}${now ? readinessLine(d) : ''}
  <section class="folds">${now ? weeklyFold() : ''}${drinkFold(d)}${foodTip(d)}${weekRow(d, told)}</section>`;
}

/** A food's page, as a sheet. */
function openFood(i: number, id: string) {
  const day = currentDate();
  const e = dayMeals(ctx.get(), day)[i]?.find((x) => x.id === id);
  if (!e) { ctx.close(); return; }
  ctx.open(foodPage(day, dayFuel(day), i, e), e.name);
}

/** "Ce mănânc acum?": the next meal, with ‹ › to step through the day, what is left of it and one advice. */
function openNext() {
  const d = ctx.today();
  const t = dayFuel(d);
  const journal = dayMeals(ctx.get(), d);
  const sum = totals(journal);
  const slots = slotsOf(d, t);
  const logged = slots.map((x) => journal[x.i]!.length > 0 || !!x.meal?.done);
  const idx = nextMeal(logged, slots.map((x) => x.time), nowMinutes());
  const next = idx != null && idx >= 0 ? idx : null;
  if (pick && (pick.date !== d || pick.i >= slots.length)) pick = null;
  const shown = pick ? pick.i : next;
  const left = t.kcal - sum.kcal;
  ctx.open(`<h2>Ce mănânc acum?</h2>
    <p class="hint">${left >= 0 ? `Mai ai ${nb(n0(left), 'kcal')}, ${nb(n0(Math.max(0, t.p - sum.p)), 'g')} de proteine și ${nb(n0(Math.max(0, t.c - sum.c)), 'g')} de carbohidrați azi.` : `Ești cu ${nb(n0(-left), 'kcal')} peste ținta zilei.`}</p>
    ${nextCard(d, slots, shown, next)}
    <p class="coach">${esc(idx == null ? nextStep() : dayAdvice(d, t, sum))}</p>`, 'Ce mănânc acum?');
}

/** The slot the + in the bar adds to: the next meal of today, or the first empty one. */
export function nextAddSlot(): number {
  const s = ctx.get();
  const d = ctx.today();
  const t = dayFuel(d);
  const journal = dayMeals(s, d);
  const slots = slotsOf(d, t);
  const logged = slots.map((x) => journal[x.i]!.length > 0 || !!x.meal?.done);
  const idx = nextMeal(logged, slots.map((x) => x.time), nowMinutes());
  return (idx != null && idx >= 0 ? slots[idx]?.i : undefined) ?? slots.find((x) => !journal[x.i]!.length)?.i ?? 0;
}

/** Another day on the same page: the sea finds its level, and the meals come in from the side of that day (main.ts).
 *  `by`: what was tapped, or a stand-in for it when the day was turned by a swipe. */
function toDay(day: string, by: HTMLElement) {
  pick = null;
  ctx.close();
  if (day === currentDate()) return;
  const head = () => document.querySelector('.pm-sec.tabs'), was = head()?.getBoundingClientRect().top;
  // only today has its review above the meals: read further down than the top, the title of the meals stays where it was
  const holds = by.closest('.pm-sec.tabs') != null || (document.querySelector('.hm')?.getBoundingClientRect().bottom ?? 0) < 120;
  date = day;
  ctx.render();
  const now = head();
  if (!now) return;
  if (holds && was != null) scrollBy(0, now.getBoundingClientRect().top - was);
  // chosen from under the meals: their title comes back in sight
  if (now.getBoundingClientRect().bottom < 0) now.scrollIntoView({ behavior: still() ? 'auto' : 'smooth' });
}

export function todayAction(el: HTMLElement): boolean {
  const s = ctx.get();
  const d = el.dataset;
  if (daysAction(el) || goalsAction(el, currentDate())) return true;
  if (d['fz'] === 'days') { daysSheet(currentDate()); return true; }
  if (d['fzday']) { toDay(d['fzday'], el); return true; }
  if (d['add'] != null) { openAdd(currentDate(), Number(d['add'])); return true; }
  // the scan button of the day: the one in the add sheet carries no meal, its day and meal are chosen there
  if (d['scan']) { scanInto(currentDate(), Number(d['scan'])); return true; }
  if (d['dx']) {
    // the dextrin goes in the meal closest to the training, so the day's carbs show it
    const day = d['d'] || currentDate();
    const g = Number(d['dx']);
    const tm = timingFor(day), times = mealSlots(day).times;
    const toMin = (x: string) => { const [h, m] = x.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0); };
    const slot = times.reduce((best, x, i) => (Math.abs(toMin(x) - toMin(tm.start)) < Math.abs(toMin(times[best] ?? '00:00') - toMin(tm.start)) ? i : best), 0);
    const before = s.days[day];
    const days = dayMeals(s, day).map((m) => [...m]);
    days[slot]!.push({ ...entryFrom(DEXTRIN, g), name: 'Dextrină ciclică (HBCD), intra-workout' });
    s.days[day] = days;
    ctx.commit(); ctx.render();
    ctx.toast(`${g} g dextrină adăugată: ${Math.round(g * 0.95)} g carbohidrați.`, () => { if (before) s.days[day] = before; else delete s.days[day]; ctx.commit(); ctx.render(); });
    return true;
  }
  if (d['nkd']) { const [i, id] = d['nkd'].split(':'); openFood(Number(i), id ?? ''); return true; }
  if (d['nst']) {
    const [i, id, dir] = d['nst'].split(':');
    const day = currentDate();
    const slot = Number(i);
    const list = dayMeals(s, day)[slot];
    const e = list?.find((x) => x.id === id);
    if (!list || !e) return true;
    s.days[day] = dayMeals(s, day).map((m, k) => (k === slot ? m.map((x) => (x.id === id ? stepEntry(x, Number(dir)) : x)) : m));
    ctx.commit(); ctx.render();
    if (document.querySelector('#sheet .food')) openFood(slot, id ?? '');
    return true;
  }
  if (d['ent']) { const [i, id] = d['ent'].split(':'); openEntryEdit(currentDate(), Number(i), id!); return true; }
  if (d['del']) {
    const day = currentDate();
    const [i, id] = d['del'].split(':');
    const before = s.days[day];
    const gone = dayMeals(s, day)[Number(i)]?.find((e) => e.id === id);
    s.days[day] = dayMeals(s, day).map((m, k) => (k === Number(i) ? m.filter((e) => e.id !== id) : m));
    // the last food of an eaten planned meal: the meal is not eaten any more, so the card can come back to it
    const meal = gone?.from ? (s.fuel.plan[day] ?? []).find((m) => m.id === gone.from && m.done) : undefined;
    if (meal && !s.days[day].some((l) => l.some((e) => e.from === meal.id))) meal.done = false;
    // the page of the food just taken out has nothing left to show
    ctx.close();
    ctx.commit(); ctx.render();
    ctx.toast('Aliment șters.', () => { if (before) s.days[day] = before; if (meal) meal.done = true; ctx.commit(); ctx.render(); });
    return true;
  }
  const a = d['az'];
  if (!a) return false;
  if (a === 'today') { toDay(ctx.today(), el); return true; }
  if (a === 'told') { openReview(d['d'] ?? ctx.today()); return true; }
  if (a === 'next') { pick = null; openNext(); return true; }
  // a meal floating on the horizon: the sheet opens on it, with ‹ › to the others
  if (a === 'mopen') { pick = { date: ctx.today(), i: Number(d['m']) }; openNext(); return true; }
  if (a === 'mprev' || a === 'mnext' || a === 'mnow') { stepMeal(a); return true; }
  if (a === 'eat') { pick = null; ctx.close(); void eatPlanned(currentDate(), Number(d['m'])); }
  if (a === 'uneat') { ctx.close(); uneatPlanned(currentDate(), Number(d['m'])); }
  if (a === 'gen') ctx.close();
  if (a === 'gen') void generateToday(currentDate()).catch(() => ctx.toast('Baza de alimente nu s-a încărcat. Verifică internetul.'));
  if (a === 'weigh') openWeigh();
  if (a === 'prep') { const m = (s.fuel.plan[currentDate()] ?? [])[Number(d['m'])]; if (m) ctx.open(`<h2>${esc(m.name)}</h2>${prepHtml(m, true)}`, esc(m.name)); }
  if (a === 'copy') {
    const day = currentDate();
    const prev = dayMeals(s, addDays(day, -1));
    const was = s.days[day];
    s.days[day] = dayMeals(s, day).map((m, i) => [...m, ...prev[i]!.map((e) => { const { from: _from, ...rest } = e; return { ...rest, id: crypto.randomUUID() }; })]);
    ctx.commit(); ctx.render();
    ctx.toast(`Mesele ${before(day)} au fost copiate.`, () => { if (was) s.days[day] = was; else delete s.days[day]; ctx.commit(); ctx.render(); });
  }
  return true;
}

/** ‹ › on the meal card: the meal before or after the one shown; landing on the next meal follows it again. */
function stepMeal(a: string) {
  const d = ctx.today();
  const t = dayFuel(d);
  const slots = slotsOf(d, t);
  const journal = dayMeals(ctx.get(), d);
  const logged = slots.map((x) => journal[x.i]!.length > 0 || !!x.meal?.done);
  const n = nextMeal(logged, slots.map((x) => x.time), nowMinutes());
  const at = pick?.date === d ? pick.i : n ?? slots.length;
  const to = a === 'mnow' ? n ?? slots.length : Math.max(0, Math.min(slots.length - 1, at + (a === 'mprev' ? -1 : 1)));
  slide = to > at ? 'r' : to < at ? 'l' : '';
  pick = a === 'mnow' || to === n ? null : { date: d, i: to };
  openNext();
}
