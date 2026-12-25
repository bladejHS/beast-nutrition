import { trainingApp } from '../logic/source.ts';
import { ctx, dayLong, dayShort, de, esc, n0, n1, nb, nowMinutes, nowTime, parseAmount, parseNum, signed } from '../app.ts';
import { foodArt } from './foodart.ts';
import { prepFor } from '../logic/prep.ts';
import { midway } from '../logic/words.ts';
import { weekFocus, why } from '../logic/coach.ts';
import { openRoster } from './roster.ts';
import { dayBase, DEFAULT_SHIFTS, onClock, SHIFT_HOURS, SHIFT_LABEL, SHIFT_SHORT, SHIFTS, type Shift } from '../logic/shift.ts';
import { RECIPES } from '../data/cookbook.ts';
import { AVOID, EVIDENCE, MINERALS } from '../data/supplements.ts';
import { DEFAULT_FACTORS } from '../logic/carbs.ts';
import { isBreakWeek, planName } from '../logic/calc.ts';
import { runOf } from '../logic/habits.ts';
import { insights, type Feedback, type FeedbackKey } from '../logic/insights.ts';
import { asPlanned, fitDay, isLight, lighten, macros, mealOptions, places, PRE_TAG, reframe, regenerate, snackOptions, substitute, swaps, tplOf, type Light, type Meal } from '../logic/mealplan.ts';
import { clearAfter, daysAhead, mealStep, moved, seedOn, type Basis, type Made } from '../logic/mealauto.ts';
import { DEXTRIN } from '../logic/foods.ts';
import { AISLES, shopLine, shopList, BUY, type ShopItem } from '../logic/shop.ts';
import { buildReport, type DayFacts } from '../logic/report.ts';
import { addDays, finishedWeeks, mondayOf } from '../logic/review.ts';
import { dayMeals, entryFrom, MEALS, relog, totals } from '../logic/store.ts';
import { toTime, type Tolerance } from '../logic/timing.ts';
import { CARB_LABEL, DEFAULT_LIMITS, DEFAULT_WEIGHTS, type Demand } from '../logic/training.ts';
import { analyseStack, microTotals, MICROS, sweatLoss, sweatRate, trainingFluid, waterTarget, type MicroEntry, type Supp } from '../logic/wellness.ts';
import { plain } from '../logic/book.ts';
import { carbsHtml, cv, openCarbs, type View } from './carbs.ts';
import { dextrinSwitch, ratedDays } from './carbmore.ts';
import { miniDial } from './clock24.ts';
import { ic } from './icons.ts';
import { waterBar } from './meals.ts';
import { back, colBars, head, leadIn, LEVELS, listRow, liveTile, longDay, lvl, miniBars, pcg, photoTile, ring, sect, SHORT, shortDate, switchRow } from './parts.ts';
import { labsHtml, stackCard } from './extra.ts';
import { bookCard, bookShort } from './book.ts';
import { dataHtml, dataLine } from './data.ts';
import { trackCard } from './goals.ts';
import { dayFuel, dayRating, fuelWeek, kitchen, latestKg, loadPantry, mealSlots, menu, notice, pantry, sessionsOn, shiftOn, timingFor, training, dextrinDay, windowNow, windowOn } from './state.ts';

const SUBS = ['home', 'carbs', 'meals', 'water', 'supp', 'micro', 'report', 'recovery', 'labs', 'data'] as const;
export type Sub = (typeof SUBS)[number];
const subOf = (v: string | undefined): Sub | undefined => SUBS.find((x) => x === v);
let sub: Sub = 'home';
/** The screen Setări shows now: its home, or one of its tools. */
export const fuelView = (): Sub => sub;
/** The meal plan shown as its own tab (2026-11-12): no way back to Fuel from it. */
let asTab = false;
export function mealsTab() { sub = 'meals'; asTab = true; try { return fuelHtml(); } finally { asTab = false; } }
let mealDay = '';
/** The day it was when the plan was last drawn: whoever was on it follows it past midnight. */
let mealToday = '';
let mealWeek = 0;
let microWeek = false;
let dk = 'Apă';
let pending: Meal[] = [];
const openMeals = new Set<string>();
let justDone = '';
let shopOpen = false;
let shiftOpen = false;

/** The catalogue again, when its tab is tapped from inside a section. */
export function fuelHome() { sub = 'home'; }
/** A section of Fuel opened from another tab (the performance plan in Plan links to water and supplements). */
export function fuelSub(v: string) { if (v === 'carbs') openCarbs('week'); sub = subOf(v) ?? sub; }
const fuelOpen = (v: Sub) => { sub = v; };

/** Opens one day of Carb cycling from anywhere in the app; the way back leads to the tab it came from. */
export function openDay(date: string, from: 'azi' | 'cicl' = 'azi') { openCarbs('week'); cv.detail = date; cv.pick = date; cv.from = from; fuelOpen('carbs'); ctx.go('fuel'); scrollTo(0, 0); }

function sleepAvg(): number | null {
  const t = training();
  const list = Array.from({ length: 7 }, (_, i) => t.sleep[addDays(ctx.today(), -i)]).filter((x): x is number => x != null);
  return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
}

export const waterOn = (d: string) => (ctx.get().drinks[d] ?? []).reduce((a, x) => a + x.ml, 0);
const litres = (ml: number) => nb(n1(ml / 1000), 'l');

const toMin = (time: string) => { const [h = 0, m = 0] = time.split(':').map(Number); return h * 60 + m; };
/** The number of a tile: it runs up to its value, and its unit stands beside it. */
const tileNum = (key: string, v: number, unit: string, decimal = false) => `<span data-count="hb-${key}" data-to="${decimal ? v.toFixed(1) : Math.round(v)}"${decimal ? ' data-fmt="1"' : ''}>${decimal ? n1(v) : n0(v)}</span>${unit ? `<small>${unit}</small>` : ''}`;

/** Setări: the tools that run behind the day as live tiles, the places to go as photos, then the plan and the app. */
function home() {
  const s = ctx.get();
  const today = ctx.today();
  const t = training();
  const sleep = sleepAvg();
  const go = (v: Sub) => `data-f="sub" data-v="${v}"`;
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const eaten = week.map((d) => totals(dayMeals(s, d)).kcal);
  const logged = eaten.filter((x) => x > 0).length;
  const w = windowOn(today);
  const target = dayFuel(today);
  const demand = fuelWeek(mondayOf(today)).days.find((d) => d.date === today)?.demand ?? 'moderate';
  const water = waterOn(today), waterT = waterTarget(latestKg(), s.waterMlKg);
  const taken = takenToday().length;
  const long = (s.fast.f24?.days ?? []).map((d) => ['luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă', 'duminică'][d]).join(', ');
  const running = (s.challenges ?? []).filter((c) => !c.result).length;
  const lastLab = s.labs.map((r) => r.date).sort().at(-1);
  const tilt = (() => { try { return localStorage.getItem('bn:tilt') === '1'; } catch { return false; } })();
  const nights = week.map((d) => { const h = t.sleep[d]; return h == null ? null : h / 9; });
  return `${sect('Azi')}
  <div class="hub">
    ${liveTile(go('water'), 'Hidratare', tileNum('w', water / 1000, 'l', true), ring('set-w', water / waterT, water >= waterT, water >= waterT ? '' : ic('drop'), 'w'), water >= waterT ? 'Ținta e atinsă' : `din ${litres(waterT)}`)}
    ${liveTile(go('carbs'), 'Carb cycling', s.fuel.cycling ? tileNum('c', target.c, 'g') : 'Oprit', lvl(s.fuel.cycling ? demand : 'rest'), s.fuel.cycling ? CARB_LABEL[demand] : 'Carbo după antrenament')}
    ${liveTile(go('supp'), 'Suplimentele mele', tileNum('s', taken, s.supps.length ? `din ${s.supps.length}` : ''), ring('set-s', s.supps.length ? taken / s.supps.length : 0, s.supps.length > 0 && taken >= s.supps.length, s.supps.length > 0 && taken >= s.supps.length ? '' : ic('pill')), !s.supps.length ? 'Lista ta e goală' : taken >= s.supps.length ? 'Toate luate azi' : 'luate azi')}
    ${liveTile('data-tab="post"', 'Post', w ? esc(w.ratio) : long ? '24 h' : 'Oprit', miniDial(w ? toMin(w.start) : 0, w ? w.eatMin : 0), w ? `${w.start}–${w.end}` : long ? esc(long) : '16:8, 14:10 sau 24 h')}
    ${liveTile(go('recovery'), 'Recuperare', sleep == null ? '–' : tileNum('r', sleep, 'h', true), sleep == null ? ring('set-m', 0, false, ic('moon')) : miniBars('set-r', nights), sleep == null ? `Somnul din ${sleepApp()}` : 'somn, media pe 7 nopți')}
    ${liveTile(go('report'), 'Raport săptămânal', tileNum('d', logged, 'din 7'), miniBars('set-d', eaten.map((x, i) => (x ? x / (dayFuel(week[i] ?? today).kcal || 1) : null))), 'zile notate')}
  </div>
  ${sect('Descoperă')}
  <div class="pics">
    ${photoTile('data-tab="cook"', 'pan', '50% 60%', 'Cookbook', `${RECIPES.length} ${de(RECIPES.length)}rețete`)}
    ${photoTile('data-tab="carte"', 'steak', '50% 60%', 'The Muscle Ladder', bookShort())}
    ${photoTile('data-tab="chal"', 'burger', '50% 45%', 'Provocări', running ? `${running} în desfășurare` : 'Fără zahăr, fast-food')}
    ${photoTile('data-tab="pept"', 'kit', '50% 38%', 'Peptide', s.glp1.on ? `Semaglutidă ${String(s.glp1.mg).replace('.', ',')} mg` : 'Împreună cu medicul')}
  </div>
  ${sect('Plan și sănătate')}
  <div class="list">
    ${listRow('data-tab="plan"', 'Planul meu', s.plan ? `Acum: ${planName(s.plan).toLowerCase()}` : '', ic('sliders'), nb(n0(s.plan?.macros.kcal ?? 0), 'kcal'))}
    ${listRow('data-mine="list"', 'Alimentele mele', 'Valorile tale, de pe etichetă', ic('bread'), s.custom.length ? String(s.custom.length) : '')}
    ${listRow(go('labs'), 'Analize', lastLab ? `Ultima pe ${shortDate(lastLab)}` : 'HbA1c, feritină, vitamina D', ic('vial'), lastLab ? String(new Set(s.labs.map((r) => r.marker)).size) : '')}
    ${listRow(go('micro'), 'Micronutrienți', 'Vitamine și minerale din mâncare', ic('leaf'))}
  </div>
  ${trackCard()}
  ${sect('Aplicația')}
  <div class="list">${listRow(go('data'), 'Date și legături', dataLine(), ic('share'))}
    ${switchRow('data-dock-tilt', tilt, 'Apa se înclină', 'Pe Acasă, odată cu telefonul', ic('tilt'))}</div>
  ${t.linked ? '' : '<p class="hint">Antrenamentele nu au ajuns încă aici (leagă RUNG sau HYBRID cu codul lor, din Date și legături), așa că folosesc o săptămână obișnuită din All Rounder.</p>'}`;
}

const sleepApp = () => (trainingApp(localStorage) === 'RUNG' ? 'RUNG' : 'ZENITH');

function recovery() {
  const s = ctx.get();
  const today = ctx.today();
  const t = training();
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const avg = sleepAvg();
  const { days } = fuelWeek(mondayOf(today), t);
  const load = dates.reduce((a, d) => a + dayRating(d, t).rating.load, 0);
  return `${back()}${head('Recuperare', `Somnul și încărcarea, din ce ai notat în ${sleepApp()}.`)}
  ${avg == null ? `<section class="card"><h2>Somn</h2><p>Niciun somn notat. Îl notezi ${sleepApp() === 'RUNG' ? 'în RUNG, la Recuperare' : 'pe ecranul Azi din ZENITH'}.</p></section>` : `<section class="card"><p class="big"><b>${n1(avg)}</b>ore de somn în medie</p>
    ${colBars('sl', dates.map((d) => { const h = t.sleep[d]; return { label: dayShort(d), v: h ?? null, text: h == null ? '' : n1(h) }; }), { max: 10, name: 'Somnul din ultimele 7 nopți', ref: { v: 7, text: '7 ore' } })}
    <p class="hint">Pentru refacere țintește minimum 7 ore pe noapte.</p></section>`}
  <section class="card"><h2>Încărcare</h2>
    <div class="line"><span>Ultimele 7 zile</span><b>${n0(load)}</b></div>
    <div class="line"><span>Zile de recuperare săptămâna asta</span><b>${days.filter((d) => d.demand === 'rest').length}</b></div>
    ${s.plan && isBreakWeek(s.plan, today) ? '<div class="line"><span>Dietă</span><b>Săptămână de pauză, la mențineri</b></div>' : ''}
    <p class="hint">Încărcarea e o estimare din tipul și durata sesiunilor.</p></section>
  ${sleepApp() === 'RUNG' ? '' : '<a class="ghost wide" href="../inner-beast/">Deschide ZENITH</a>'}`;
}

type Plan = Record<string, Meal[]>;
/** The dishes of the days around this one: variety compares with them. */
const nearby = (date: string, plan: Plan) => [-2, -1, 1].flatMap((k) => plan[addDays(date, k)] ?? []).map(tplOf);

function genDay(date: string, seed: number, plan: Plan = ctx.get().fuel.plan): Meal[] {
  const s = ctx.get();
  const sl = mealSlots(date);
  return regenerate(plan[date] ?? [], mealTarget(date), sl.shares, sl.times, sl.tags, kitchen(), s.fuel.prefs, seed, sl.fatShares, nearby(date, plan), weekFocus(date), sl.work);
}

/** What the day's meals have to be made for now (logic/mealauto.ts). */
function basisOn(date: string): Basis {
  const { kcal, p, c, f } = mealTarget(date), sl = mealSlots(date), x = ctx.get().fuel.prefs;
  return {
    kcal, p, c, f, times: sl.times.join(' '),
    frame: `${sl.demand} ${sl.tags.map((t) => (t === PRE_TAG ? 'p' : t ? 'a' : '-')).join('')} ${sl.work.map(Number).join('')}`,
    prefs: [Math.min(4, x.meals), x.exclude, x.allergies, x.maxCook].join('|'),
  };
}

/** Keeps a day's meals with what they were made for, so a later change of either is noticed. */
function putDay(date: string, list: Meal[]) {
  const f = ctx.get().fuel;
  f.plan[date] = list;
  f.made[date] = basisOn(date);
}

/** The app answers for the whole day: it makes every menu, or this one was asked for. Any other day holds only the meals
 *  the user put there, and none is added to them. */
const hasMenu = (date: string) => { const f = ctx.get().fuel; return !!f.prefs.auto || !!f.made[date]; };
/** Nothing left of a menu: what is put on that day next stands alone. */
const endMenu = (date: string) => { const f = ctx.get().fuel; if (!f.plan[date]?.length) delete f.made[date]; };

/** The slot of the journal each planned meal of a day has. */
export function slotsIn(date: string, list: Meal[]): number[] {
  const journal = dayMeals(ctx.get(), date);
  return places(list, mealSlots(date).times, (m) => journal.findIndex((l) => l.some((e) => e.from === m.id))).map((i) => Math.min(i, MEALS.length - 1));
}

/** What a slot of the journal is called on a day: its number, unless a snack is planned there and nothing else. */
export function slotName(date: string, i: number): string {
  const list = ctx.get().fuel.plan[date] ?? [], at = slotsIn(date, list), here = list.filter((_, k) => at[k] === i);
  return here.length && here.every((m) => m.snack) ? 'Gustare' : MEALS[i] ?? 'Masa';
}

/** Today's meals whose hour passed at least so many minutes ago; a negative number looks that far ahead. */
function behind(min: number, firstMeal = '08:00'): (m: Meal) => boolean {
  const base = dayBase(firstMeal);
  // before the day's own start (a night shift's day opens at noon) nothing is behind
  if (nowMinutes() < base) return () => false;
  const until = onClock(nowTime(), base) - min;
  return (m) => onClock(m.time, base) <= until;
}

/** What was noted by hand on a day, by slot: not from its planned meals, and not the training drink, which the target
 *  already keeps apart. */
const byHand = (date: string, list: Meal[]) => dayMeals(ctx.get(), date).map((slot) => slot.filter((e) => !list.some((m) => m.id === e.from) && !e.name.startsWith(DEXTRIN.name)));

const kcalIn = (list: Meal[]) => macros(list.flatMap((m) => m.items), pantry.map).kcal;

/**
 * Today after food eaten outside the plan, or more of a planned meal: the meals ahead make up for it. Only what was eaten
 * counts: a meal the user put on the day on purpose does not make the others smaller.
 */
function afterExtra(list: Meal[], other: (m: Meal) => boolean, open: (m: Meal) => boolean): Meal[] {
  const today = ctx.today(), eaten = totals(dayMeals(ctx.get(), today)).kcal;
  if (!eaten) return list;
  // three hours past its time and nothing noted for it: that meal was skipped
  const skipped = behind(180, mealSlots(today).times[0]);
  const ahead = list.filter((m) => !m.done && !other(m) && !skipped(m));
  const extra = eaten - kcalIn(list.filter((m) => !ahead.includes(m)));
  return lighten(list, Math.min(extra, eaten + kcalIn(ahead) - dayFuel(today).kcal), pantry.map, (m) => ahead.includes(m) && open(m));
}

/** The meals on the day's present hours, when the day has as many as it should; the ones that stay keep theirs. */
function onHours(list: Meal[], sl: ReturnType<typeof mealSlots>, stays: (m: Meal) => boolean): Meal[] {
  const base = dayBase(sl.times[0] ?? '08:00');
  const order = list.filter((m) => !m.snack).sort((a, b) => onClock(a.time, base) - onClock(b.time, base));
  if (order.length !== sl.times.length) return list;
  return list.map((m) => { const k = order.indexOf(m); return k < 0 || m.done || stays(m) ? m : { ...m, time: sl.times[k] ?? m.time, tag: sl.tags[k] ?? m.tag }; });
}

/**
 * One day brought in line with its target, its hours and the preferences, null when it already is. The dishes stay
 * wherever they can: only the amounts follow the target. By itself it never replaces a dish of today, nor of a menu that
 * was asked for. `byUser`: right after a change made by hand, when those follow too, whatever the hour.
 */
export function settleDay(date: string, plan: Plan, byUser = false): { list: Meal[]; made: Made; fresh: boolean } | null {
  const s = ctx.get();
  const list = plan[date], was = s.fuel.made[date], now = basisOn(date), today = date === ctx.today();
  if (!list) return ownDay(date) ? null : { list: genDay(date, seedOn(date), plan), made: now, fresh: true };
  const sl = mealSlots(date), started = !byUser && today, sameDishes = started || (!byUser && !s.fuel.prefs.auto);
  const hand = today ? byHand(date, list) : [], slots = slotsIn(date, list);
  // a planned meal with something else noted in its place is over, like an eaten one
  const over = new Set(list.filter((m, i) => !m.done && hand[slots[i] ?? i]?.length).map((m) => m.id));
  const other = (m: Meal) => over.has(m.id);
  const soon = started ? behind(-45, sl.times[0]) : () => false;
  const stays = (m: Meal) => soon(m) || other(m), open = (m: Meal) => !m.done && !m.snack && !stays(m);
  const full = asPlanned(list, was?.light, open, pantry.map), sum = macros(full.flatMap((m) => m.items), pantry.map);
  const step = byUser && !was && full.some((m) => !m.done && !m.snack) ? 'dishes' : mealStep(full, sum.kcal, was, now, sameDishes);
  const settled = (): { day: Meal[]; note?: Made['note'] } => {
    if (!step || step === 'adopt') return { day: full };
    // where the dishes stay the amounts go as far as they can; the card offers the rest
    const fit = step === 'grams' ? fitDay(full, was ?? sum, now, pantry.map, stays, sameDishes ? 1 : undefined) : null;
    if (fit) return { day: onHours(fit, sl, stays), ...(was && !moved(was, now) ? {} : { note: 'grams' }) };
    if (sameDishes) return { day: onHours(full, sl, stays) };
    const next = reframe(full, now, sl, kitchen(), s.fuel.prefs, seedOn(date), { recent: nearby(date, plan), focus: weekFocus(date), locked: stays });
    return { day: next, note: next.map(tplOf).sort().join() === full.map(tplOf).sort().join() ? 'grams' : 'dishes' };
  };
  const { day, note } = settled();
  const out = today ? afterExtra(day, other, open) : day;
  if (!step && Math.abs(kcalIn(out) - kcalIn(list)) < 40 && out.every((m, i) => m.name === list[i]?.name)) return null;
  const light: Light = {};
  out.forEach((m, i) => {
    const from = day[i]?.items ?? m.items, l = was?.light?.[m.id];
    if (from !== m.items) light[m.id] = { from, to: m.items }; else if (l && isLight(m, was?.light)) light[m.id] = l;
  });
  const made: Made = { ...(step ? now : was ?? now), ...(note && !byUser ? { note, at: ctx.today() } : {}), light };
  if (!Object.keys(light).length) delete made.light;
  return { list: out, made, fresh: false };
}

/** How many kcal the day's meals gave up for what was eaten outside the plan. */
const gaveUp = (list: Meal[], made: Made | undefined) => list.filter((m) => isLight(m, made?.light)).reduce((a, m) => a + macros(made?.light?.[m.id]?.from ?? [], pantry.map).kcal - kcalIn([m]), 0);
/** This meal is smaller today than it was planned, for Acasă. */
export const smaller = (date: string, m: Meal) => !m.done && isLight(m, ctx.get().fuel.made[date]?.light);

/** Today without a menu, but with food already noted by hand: the user eats their own way, so no menu is put over it. */
const ownDay = (date: string) => date === ctx.today() && byHand(date, []).flat().length > 0;
/** The days kept in line now: the ones a menu was asked for, or, when the app makes it by itself, all of them up to Sunday
 *  and next week too while it is on the screen. */
export const menuDays = () => (ctx.get().fuel.prefs.auto ? daysAhead(ctx.today(), mealWeek === 1) : daysPlanned());
/** This day's menu is about to make itself, so nothing has to be tapped. */
export const menuComes = (date: string) => { const f = ctx.get().fuel; return !!f.prefs.auto && !menu.failed && !f.plan[date] && menuDays().includes(date) && !ownDay(date); };

/** The day's target for the meals: with cyclic dextrin in a hard session, its carbs are kept out of the meals
 *  (2026-11-16), so the dextrin and the meals together make the day's carbs. */
export function mealTarget(date: string) {
  const t = dayFuel(date);
  const { on, dx } = dextrinDay(date);
  if (!on || !dx) return t;
  const c = Math.round(dx.g * 0.95);
  return { ...t, c: Math.max(0, t.c - c), kcal: t.kcal - Math.round(dx.g * 3.8) };
}

const isPast = (d: string) => d < ctx.today();
const needFoods = () => { if (pantry.foods.length) return false; void loadPantry().then(() => ctx.render()).catch(() => { pantry.failed = true; ctx.render(); }); return true; };

/** A number stays on the line of its unit, and a range in one piece: neither "200 °C" nor "1–2 minute" is cut in two. */
const unsplit = (text: string) => esc(text).replace(/(\d)–(?=\d)/g, '$1\u2060–\u2060').replace(/(\d) (?=(?:°C|g|ml|l|cm|min|minute)(?![a-zăâîșț]))/g, '$1\u00a0');

/** The meal's preparation (logic/prep.ts): the steps with times and temperatures, the seasoning, the tricks. */
export function prepHtml(m: Meal, open = false) {
  const p = prepFor(m.name, m.items.map((it) => ({ name: pantry.map.get(it.foodId)?.name ?? '', g: it.g, role: it.role })), tplOf(m));
  if (!p.steps.length) return `<p class="hint">${esc(m.steps)}</p>`;
  return `<details class="sub prep"${open ? ' open' : ''}><summary>Mod de preparare<small>${p.min ? `cam ${p.min} min` : 'fără gătit'}</small></summary>
    <ol class="steps">${p.steps.map((x) => `<li>${unsplit(x)}</li>`).join('')}</ol>
    ${p.tips.length ? `<h3>Ca să iasă bine</h3>${p.tips.map((x) => `<p>${esc(x)}</p>`).join('')}` : ''}
    ${p.min ? '<p class="hint">Cantitățile sunt crude, cântărite înainte de gătit. Condimentele, sarea, lămâia și oțetul nu se numără.</p>' : ''}</details>`;
}

const GRIP = '<svg viewBox="0 0 12 18" fill="currentColor"><circle cx="3" cy="3" r="1.4"/><circle cx="9" cy="3" r="1.4"/><circle cx="3" cy="9" r="1.4"/><circle cx="9" cy="9" r="1.4"/><circle cx="3" cy="15" r="1.4"/><circle cx="9" cy="15" r="1.4"/></svg>';

function mealCard(m: Meal, i: number) {
  const t = macros(m.items, pantry.map);
  const past = isPast(mealDay);
  const day = ctx.get().fuel.plan[mealDay] ?? [m];
  const grip = !past && !m.done ? `<span class="mdrag" data-drag="${i}" title="Trage pe altă masă ca să le schimbi, sau pe o zi ca s-o muți" aria-hidden="true">${GRIP}</span>` : '';
  const note = [m.tag, m.work ? 'La muncă: rece, fără tacâmuri' : ''].filter(Boolean).join('. ');
  return `<details class="mealc${m.done ? ' done' : ''}${m.done && m.id === justDone ? ' justdone' : ''}" data-id="${m.id}" data-key="p:${m.id}" ${openMeals.has(m.id) ? 'open' : ''}><summary><span class="mf">${foodArt(m.name, m.items.map((it) => pantry.map.get(it.foodId)?.name ?? ''), 'sm')}${m.done ? ic('check') : ''}</span><span class="mb"><b>${esc(m.name)}</b><small>${esc(m.time)}, ${nb(n0(t.kcal), 'kcal')}${m.done ? ', mâncată' : ''}</small>${note ? `<small>${esc(note)}</small>` : ''}</span>${grip}</summary>
    <p>${pcg(t)}</p>
    <ul class="ings">${m.items.map((it, k) => { const f = pantry.map.get(it.foodId); return `<li class="dish"><span><b>${esc(f?.name ?? '')}</b></span><i class="dots" aria-hidden="true"></i><em>${nb(n0(it.g), 'g')}</em>${past ? '' : `<button class="ib" data-f="sw" data-m="${i}" data-i="${k}" aria-label="Schimbă ${esc(midway(f?.name ?? ''))}">${ic('swap')}</button>`}</li>`; }).join('')}</ul>
    <p class="hint">${esc(why(m, day, pantry.map))}</p>
    ${prepHtml(m)}
    ${past ? '' : `<button class="${m.done ? 'ghost' : 'primary'} wide" data-f="${m.done ? 'uneat' : 'eat'}" data-m="${i}">${m.done ? 'Scoate din jurnal' : 'Am mâncat'}</button><div class="btns trio"><button class="ghost" data-f="opts" data-m="${i}">Variante</button>${m.done ? '' : `<button class="ghost" data-f="move" data-m="${i}">Mută</button>`}<button class="ghost" data-f="rm" data-m="${i}">Scoate</button></div>`}</details>`;
}

/** On the shelf the size is looked for first: "2 × 500 g", and under it what it comes in. */
function shelf(x: ShopItem) {
  const l = shopLine(x), size = /^(.*?) (\d[\d.,]* ?(?:kg|g|ml|L))(, .*)?$/.exec(l.what), n = parseInt(l.qty, 10);
  if (l.qty.startsWith('≈')) return { ...l, qty: l.qty.replace('≈ ', 'cam ') };
  if (size) return { ...l, qty: `${l.qty} ${size[2] ?? ''}`.replace('L', 'l'), what: `${size[1] ?? ''}${size[3] ?? ''}` };
  const many: Record<string, string> = { 'bucată': 'bucăți', 'căpățână': 'căpățâni', 'cofraj de 10': 'cofraje de 10' };
  return { ...l, qty: String(n), what: n === 1 ? l.what : many[l.what] ?? l.what };
}

/** The day's numbers as bars: what was eaten, over what is planned, out of the target. A day still ahead has only its plan. */
function dayBars(goal: Four, plan: Four, ate: Four, ahead: boolean): string {
  const lines: [keyof Four, string, string][] = [['kcal', 'Calorii', 'kcal'], ['p', 'Proteine', 'g'], ['c', 'Carbohidrați', 'g'], ['f', 'Grăsimi', 'g']];
  const share = (v: number, k: keyof Four) => Math.max(0, Math.min(1, v / (goal[k] || 1))).toFixed(3);
  return `<ul class="mx">${lines.map(([k, name, unit]) => `<li class="${k === 'kcal' ? 'k' : k}"><span>${name}</span><b>${n0(ahead ? plan[k] : ate[k])}<small> din ${nb(n0(goal[k]), unit)}</small></b><i class="track">${ahead || !plan[k] ? '' : `<u class="soft" data-bar="mxp-${k}" data-to="${share(plan[k], k)}"></u>`}<u data-bar="mx-${k}" data-to="${share(ahead ? plan[k] : ate[k], k)}"></u></i></li>`).join('')}</ul>
    ${ahead || !plan.kcal ? '' : '<p class="key mx-k"><span><i></i>Mâncat</span><span><i class="soft"></i>Planificat</span></p>'}`;
}
interface Four { kcal: number; p: number; c: number; f: number }

const tableRow = (label: string, x: { kcal: number; p: number; c: number; f: number }) => `<tr><th scope="row">${label}</th><td>${n0(x.kcal)}</td><td>${n0(x.p)}</td><td>${n0(x.c)}</td><td>${n0(x.f)}</td></tr>`;

/** The shopping list of the week on screen, from today on (src/logic/shop.ts), and what is ticked on it. */
function shopNow() {
  const s = ctx.get();
  kitchen();
  const monday = addDays(mondayOf(ctx.today()), mealWeek * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => d >= ctx.today());
  return { monday, days, done: s.fuel.shopTicks[monday] ?? [], list: shopList(days.map((d) => s.fuel.plan[d] ?? []), pantry.map, s.fuel.packs) };
}

/** The list as plain text, for a message or a note: only what is not ticked yet, by aisle. */
export function shopText(days: string[], list: ShopItem[], done: string[]): string {
  const left = list.filter((x) => !done.includes(x.key));
  const span = days.length === 7 ? 'toată săptămâna' : days.length === 1 ? dayShort(days[0]!) : `${dayShort(days[0]!)}–${dayShort(days.at(-1)!)}`;
  const parts = AISLES.filter((a) => left.some((x) => x.aisle === a)).map((a) => `${a}\n${left.filter((x) => x.aisle === a).map((x) => { const l = shopLine(x); return `☐ ${x.name}: ${l.buy} (${l.note})`; }).join('\n')}`);
  return `Lista de cumpărături, ${span}\nCantități crude, la pachetele obișnuite din Lidl, Kaufland și Profi.\n\n${parts.join('\n\n')}`;
}

/** The day's shift (2026-11-21, the user: "lucrez în 3 schimburi, nu fac mereu antrenamentul seara"). */
function shiftCard(date: string, past: boolean) {
  const f = ctx.get().fuel;
  const on = shiftOn(date);
  const def = (k: Shift) => ({ ...DEFAULT_SHIFTS[k], ...f.shiftDefs?.[k] });
  const first = mealSlots(date).times[0] ?? '08:00';
  const line = on
    ? on.kind === 'night'
      ? `Te trezești la ${on.def.wake}, prima masă la ${first}, antrenament la ${on.def.train}, înainte de tură. Mesele mari rămân înainte de tură; cele din tură sunt mai ușoare.`
      : `Te trezești la ${on.def.wake}, prima masă la ${first}, antrenament la ${on.def.train}.`
    : `Fără tură aleasă: mesele pornesc la ${first} și antrenamentul e la ora obișnuită.`;
  return `<details class="card" id="shiftc" ${shiftOpen ? 'open' : ''}><summary>${leadIn(ic('clock'))}<span><b>Tura</b><small>${on ? `${SHIFT_LABEL[on.kind]}, ${SHIFT_HOURS[on.kind]}` : 'Fără tură aleasă'}</small></span></summary>
    ${past ? '' : `<div class="shifts">${SHIFTS.map((k) => `<button data-f="shift" data-d="${date}" data-v="${k}" class="${on?.kind === k ? 'on' : ''}" aria-pressed="${on?.kind === k}"><b>${SHIFT_LABEL[k]}</b><small>${SHIFT_HOURS[k]}</small></button>`).join('')}</div>`}
    <p class="hint">${line}</p>
    ${past ? '' : `<button class="ghost wide" data-f="roster">${ic('camera')}Citește planificarea din poză</button>
    <details class="sub"><summary>Toată săptămâna și orele turelor</summary>
      <p class="hint">Pune tura pe toată săptămâna, apoi marchează zilele libere. Mesele trec pe noile ore; se schimbă doar cele care nu mai merg cu tura.</p>
      <div class="chips">${SHIFTS.filter((k) => k !== 'off').map((k) => `<button data-f="shiftw" data-d="${date}" data-v="${k}">${SHIFT_LABEL[k]}</button>`).join('')}<button data-f="shiftw" data-d="${date}" data-v="">Fără ture</button></div>
      ${SHIFTS.map((k) => `<h3>${SHIFT_LABEL[k]}</h3><div class="grid2"><label class="field">Trezire<input type="time" data-shdef="${k}:wake" value="${def(k).wake}"></label><label class="field">Antrenament<input type="time" data-shdef="${k}:train" value="${def(k).train}"></label></div>`).join('')}</details>`}
  </details>`;
}

/** After a change made by hand (a shift, the dextrin, the preferences): the menus from today on follow at once. */
function replan(dates: string[]) {
  const f = ctx.get().fuel;
  for (const d of dates) {
    const next = d >= ctx.today() && f.plan[d]?.length && hasMenu(d) ? settleDay(d, f.plan, true) : null;
    if (next) { f.plan[d] = next.list; f.made[d] = next.made; }
  }
}
const daysPlanned = () => Object.entries(ctx.get().fuel.plan).filter(([d, list]) => d >= ctx.today() && list.length > 0 && hasMenu(d)).map(([d]) => d);

/** What goes in the box for the shift (2026-11-28): the meals at work, what to pack, and what to do the evening before. */
function packCard(list: Meal[], past: boolean): string {
  const work = list.filter((m) => m.work && !m.done);
  if (!work.length || past) return '';
  const total = new Map<string, number>();
  for (const m of work) for (const it of m.items) { const n = pantry.map.get(it.foodId)?.name ?? ''; if (n && it.g > 0) total.set(n, (total.get(n) ?? 0) + it.g); }
  const k = macros(work.flatMap((m) => m.items), pantry.map);
  return `<section class="card"><div class="ch"><h2>La pachet pentru tură</h2><span class="hint">${nb(n0(k.kcal), 'kcal')}</span></div>
    <p class="hint">Fără tacâmuri și fără încălzire. Ce se gătește (carnea, ouăle, fasolea) se face seara dinainte și stă la frigider; dimineața doar asamblezi și pui în cutie.</p>
    ${work.map((m) => `<p><b>${esc(m.time)}</b> ${esc(m.name)}</p>`).join('')}
    <ul class="ings">${[...total].map(([n, g]) => `<li class="dish"><span><b>${esc(n)}</b></span><i class="dots" aria-hidden="true"></i><em>${nb(n0(g), 'g')}</em></li>`).join('')}</ul>
    <p class="hint">Gramajele sunt pentru alimentele crude, ca în restul planului. Ia și apă; la jerky sau ton, mai multă.</p></section>`;
}

/** What the app changed on the day by itself. */
const TOLD: Record<NonNullable<Made['note']>, string> = {
  grams: 'Cantitățile s-au potrivit singure cu ținta zilei.',
  dishes: 'O parte din mese s-au schimbat singure, ca să se potrivească zilei.',
};

function meals() {
  const s = ctx.get();
  const bk = asTab ? '' : back();
  if (pantry.failed) return `${bk}<section class="card"><h2>Baza de alimente nu s-a încărcat</h2><p>Planul de mese are nevoie de ea. Verifică internetul și încearcă din nou.</p><button class="primary wide" data-f="retry">Încearcă din nou</button></section>`;
  if (needFoods()) return `${bk}<div class="skel"></div><div class="skel"></div><div class="skel"></div>`;
  if (mealDay === mealToday && mealToday !== ctx.today()) mealDay = '';
  mealToday = ctx.today();
  const monday = addDays(mondayOf(ctx.today()), mealWeek * 7);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  if (!dates.includes(mealDay)) mealDay = dates.includes(ctx.today()) ? ctx.today() : dates[0] ?? ctx.today();
  const list = s.fuel.plan[mealDay] ?? [];
  const t = dayFuel(mealDay);
  const sum = macros(list.flatMap((m) => m.items), pantry.map);
  const ate = totals(dayMeals(s, mealDay));
  const { days: shopDays, list: shop, done: ticked } = shopNow();
  const p = s.fuel.prefs;
  const past = isPast(mealDay);
  const mt = mealTarget(mealDay);
  const made = s.fuel.made[mealDay], told = !past && made?.note && made.at && made.at >= addDays(ctx.today(), -1) ? made.note : null;
  // what was given up for the food eaten outside the plan is not missing from it
  const given = gaveUp(list, made), off = sum.kcal + given - mt.kcal;
  const whole = list.length > 0 && hasMenu(mealDay);
  const stale = !past && whole && Math.abs(off) > mt.kcal * 0.06 && list.some((m) => !m.done);
  const { days } = fuelWeek(monday);
  const dem = (d: string) => days.find((x) => x.date === d)?.demand ?? 'moderate';
  const left = shop.filter((x) => !ticked.includes(x.key)).length;
  const waiting = menuComes(mealDay);
  const shopFor = shopDays.length === 7 ? 'toată săptămâna' : shopDays.length === 1 ? 'doar azi' : `${esc(dayShort(shopDays[0] ?? ''))}–duminică`;
  return `${bk}${asTab ? '' : head('Plan alimentar', 'Pe ținta zilei, cu înlocuiri și lista de cumpărături.')}
  <div class="seg"><button data-f="mwk" data-v="0" class="${mealWeek === 0 ? 'on' : ''}" aria-pressed="${mealWeek === 0}">Săptămâna asta</button><button data-f="mwk" data-v="1" class="${mealWeek === 1 ? 'on' : ''}" aria-pressed="${mealWeek === 1}">Săptămâna viitoare</button></div>
  <div class="dayrow">${dates.map((d) => { const sh = s.fuel.shifts[d], n = (s.fuel.plan[d] ?? []).length; return `<button data-f="mday" data-v="${d}" class="${d === mealDay ? 'on' : ''}" aria-pressed="${d === mealDay}" aria-label="${esc(longDay(d))}, ${CARB_LABEL[dem(d)]}${n ? `, ${n === 1 ? 'o masă' : `${n} mese`}` : ''}${sh ? `, ${SHIFT_LABEL[sh]}` : ''}"><small>${esc(dayShort(d))}</small><b>${Number(d.slice(8))}</b>${lvl(dem(d))}${dates.some((x) => s.fuel.shifts[x]) ? `<small>${sh ? SHIFT_SHORT[sh] : ''}</small>` : ''}</button>`; }).join('')}</div>
  <section class="card mplan"><h2 class="cap">${esc(dayLong(mealDay))}</h2><p class="day-l">${lvl(dem(mealDay))}<span>${CARB_LABEL[dem(mealDay)]}, ${nb(n0(t.kcal), 'kcal')}</span></p>
    ${stale ? `<div class="note"><p>Mesele zilei au cu ${nb(n0(Math.abs(off)), 'kcal')} ${off < 0 ? 'mai puțin' : 'mai mult'} decât ținta.</p><button class="ghost" data-f="fill">${off < 0 ? 'Completează ziua' : 'Potrivește mesele'}</button></div>` : given ? `<p class="hint">Ai mâncat peste plan, așa că mesele rămase azi au mai puțini carbohidrați și mai puțină grăsime. Proteinele au rămas.</p>` : told ? `<p class="hint">${TOLD[told]}</p>` : ''}
    ${list.map(mealCard).join('') || (past ? '<p class="hint">Nicio masă planificată în ziua asta.</p>' : waiting ? '<p role="status">Meniul zilei se face singur, imediat.</p>' : '<p>Nicio masă planificată. Notezi ce mănânci pe Acasă sau ceri aici un meniu pe ținta zilei.</p>')}
    ${past || waiting ? '' : `<div class="btns"><button class="${whole ? 'ghost' : 'primary'}" data-f="gen">${whole ? 'Refă ziua' : 'Fă meniul zilei'}</button><button class="ghost" data-f="genw">${whole ? 'Refă săptămâna' : 'Toată săptămâna'}</button></div>${list.length ? '<p class="hint">Mesele mâncate și cele alese de tine rămân. Cantitățile sunt pentru alimente crude, cântărite înainte de gătit.</p>' : ''}${list.some((m) => !m.done) ? '<button class="lnk" data-f="clear">Golește ziua</button>' : ''}`}
  </section>
  <section class="card"><div class="ch"><h2>Cifrele zilei</h2>${past ? '<span class="hint">Zi încheiată</span>' : ''}</div>
    ${dayBars(t, sum, ate, mealDay > ctx.today())}
    <div class="list">${past ? '' : dextrinSwitch(mealDay, true)}
      <details class="card" data-keep="day-table"><summary>${leadIn(ic('table'))}<span><b>Toate cifrele</b><small>Țintă, planificat și mâncat</small></span></summary><table class="tbl"><thead><tr><td></td><th scope="col">kcal</th><th scope="col">P</th><th scope="col">C</th><th scope="col">G</th></tr></thead><tbody>${tableRow('Țintă', t)}${mt.c !== t.c ? tableRow('Din mese', mt) : ''}${list.length ? tableRow('Planificat', sum) : ''}${tableRow('Mâncat', ate)}</tbody></table></details></div></section>
  ${packCard(list, past)}
  ${sect('Organizare')}
  <div class="list">
  ${shiftCard(mealDay, past)}
  ${shop.length ? `<details class="card" ${shopOpen ? 'open' : ''} id="shopc"><summary>${leadIn(ic('bag'))}<span><b>Lista de cumpărături</b><small>${left ? `${left} ${left === 1 ? 'produs' : `${de(left)}produse`}, ${shopFor}` : 'Ai bifat tot'}</small></span></summary>
    ${AISLES.filter((a) => shop.some((x) => x.aisle === a)).map((a) => `<h3>${a}</h3>${shop.filter((x) => x.aisle === a).map((x) => { const l = shelf(x); const done = ticked.includes(x.key); return `<div class="shop${done ? ' done' : ''}"><input type="checkbox" data-shop="${esc(x.key)}" ${done ? 'checked' : ''} aria-label="Cumpărat: ${esc(x.name)}"><button data-f="pack" data-v="${esc(x.key)}"><span><b>${esc(x.name)}</b><small>${esc(l.note)}</small></span><em>${esc(l.qty)}<small>${esc(l.what)}</small></em></button></div>`; }).join('')}`).join('')}
    <div class="btns"><button class="primary" data-f="shopshare">${ic('share')}Trimite lista</button>${ticked.length ? '<button class="ghost" data-f="shopclear">Debifează tot</button>' : ''}</div>
    <p class="hint">Pleacă ce n-ai bifat încă, pe WhatsApp, în Notițe sau oriunde alegi. Cantitățile sunt crude, din mesele nemâncate, rotunjite la pachetele obișnuite din Lidl, Kaufland și Profi. Dacă pe raft gramajul e altul, apasă pe produs și îl corectezi.</p></details>` : ''}
  <details class="card" data-keep="prefs"><summary>${leadIn(ic('sliders'))}<span><b>Preferințe</b><small>${Math.min(4, p.meals)} mese pe zi, gata în ${nb(p.maxCook, 'min')}</small></span></summary><form id="pf">
    <label class="field">Mese pe zi<select name="meals">${[3, 4].map((n) => `<option ${n === Math.min(4, p.meals) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="field">Exclud, separate prin virgulă<input name="exclude" value="${esc(p.exclude)}" placeholder="somon, nuci"></label>
    <label class="field">Alergii<input name="allergies" value="${esc(p.allergies)}" placeholder="lapte, arahide"></label>
    <label class="field">Timp de gătit maxim pe masă, în minute<input name="maxCook" type="text" inputmode="numeric" value="${p.maxCook}"></label>
    <label class="check"><input type="checkbox" name="auto" ${p.auto ? 'checked' : ''}><span>Meniul se face singur pe zilele următoare, cu lista de cumpărături. Nebifat, se face doar când îl ceri.</span></label>
    <label class="check"><input type="checkbox" name="atWork" ${p.atWork === false ? '' : 'checked'}><span>În zilele cu tură, mesele din timpul turei sunt de luat la pachet: fără tacâmuri și fără încălzire</span></label>
    <button class="primary wide">Salvează</button></form></details>
  ${listRow('data-mine="list"', 'Alimentele mele', 'Valorile tale, de pe etichetă', ic('bread'), s.custom.length ? String(s.custom.length) : '')}</div>`;
}

function water() {
  const s = ctx.get();
  const today = ctx.today();
  const target = waterTarget(latestKg(), s.waterMlKg);
  const drank = waterOn(today);
  const mins = sessionsOn(today).reduce((a, x) => a + x.min, 0);
  const fl = trainingFluid(mins, s.sweat);
  const w = windowOn(today);
  return `${back()}${head('Hidratare', 'Apa zilei, după greutatea ta și antrenament.')}
  <section class="card water"><p class="big"><b data-count="wtr" data-fmt="1" data-to="${(drank / 1000).toFixed(1)}">${n1(drank / 1000)}</b>din ${litres(target)}</p>
    ${waterBar(s.drinks[today] ?? [], target)}
    <div class="chips four">${[200, 250, 330, 500].map((m) => `<button data-f="drink" data-v="${m}" aria-label="Adaugă ${m} ml">+${m}</button>`).join('')}</div>
    <div class="seg">${['Apă', 'Cafea/ceai', 'Altceva'].map((k) => `<button data-f="dk" data-v="${k}" class="${dk === k ? 'on' : ''}" aria-pressed="${dk === k}">${k.replace('/', ' sau ')}</button>`).join('')}</div>
    ${(s.drinks[today] ?? []).slice(-6).reverse().map((d) => `<div class="line" data-key="dr:${d.id}"><span>${esc([d.time, d.kind?.toLowerCase()].filter(Boolean).join(', '))}</span><b>${nb(d.ml, 'ml')}</b><button class="xs" data-f="undrink" data-v="${d.id}" aria-label="Șterge ${d.ml} ml de la ${esc(d.time)}">${ic('close')}</button></div>`).join('')}
    ${w && !windowNow(w).eating ? '<p class="hint">Apa și băuturile fără calorii sunt permise în post.</p>' : ''}</section>
  <section class="card"><h2>Azi la antrenament</h2><p>${mins ? `${mins} ${de(mins)}minute planificate.` : 'Fără sesiuni planificate.'} ${fl && mins ? `La rata ta medie de ${n1(fl.rate)} l pe oră ai pierde cam ${litres(fl.litres * 1000)}.` : 'Măsoară rata de transpirație ca să vezi cât pierzi.'}</p><p class="hint">Informativ, nu o prescripție de lichide sau electroliți.</p></section>
  ${bookCard(14, 15, 'Apa: bei după sete, culoarea urinei îți spune restul', 'water')}
  <details class="card"><summary><b>Rata de transpirație</b></summary><form id="sf2"><div class="grid2">
    <label class="field">Greutate înainte, kg<input name="pre" type="text" inputmode="decimal" required></label><label class="field">Greutate după, kg<input name="post" type="text" inputmode="decimal" required></label>
    <label class="field">Lichide băute, l<input name="fluidL" type="text" inputmode="decimal" value="0" required></label><label class="field">Urină, l<input name="urineL" type="text" inputmode="decimal" value="0" required></label>
    <label class="field">Durată, ore<input name="hours" type="text" inputmode="decimal" required></label><label class="field">Notă<input name="note"></label></div><button class="primary wide">Calculează</button></form>
    ${[...s.sweat].reverse().slice(0, 6).map((x) => `<div class="line"><span>${esc(shortDate(x.date))}${x.note ? `, ${esc(x.note)}` : ''}</span><b>${sweatRate(x) == null ? 'nu iese' : `${n1(sweatRate(x) ?? 0)} l pe oră`}</b><em>${litres(sweatLoss(x) * 1000)}</em><button class="xs" data-f="delsweat" data-v="${x.id}" aria-label="Șterge testul din ${esc(shortDate(x.date))}">${ic('close')}</button></div>`).join('')}</details>
  <details class="card"><summary><b>Minerale</b></summary>${MINERALS.map(([a, b]) => `<p><b>${a}.</b> ${esc(b)}</p>`).join('')}</details>
  <details class="card"><summary><b>Țintă și memento</b></summary>
    <label class="field">Țintă, ml pe kg. 35 e un ghid general, ajustabil.<input type="text" inputmode="numeric" id="mlkg" value="${s.waterMlKg}"></label>
    <label class="field">Memento în minute, 0 = oprit<input type="text" inputmode="numeric" id="rem" value="${s.remindMin}"></label>
    <p class="hint">Mementoul merge doar cât aplicația e deschisă.</p></details>`;
}

/** Ticked today, of those still on the list: a deleted one leaves its tick behind. */
const takenToday = (): Supp[] => { const s = ctx.get(), log = s.suppLog[ctx.today()] ?? []; return s.supps.filter((x) => log.includes(x.id)); };
/** One taken only around training has no fixed days, so no day is missed without it. */
const daily = (x: Supp) => !/antren|interval|sprint|nevoie|s[ăa]pt/i.test(x.freq);
/** Days in a row with everything daily ticked, each supplement from the day it came on the list. */
function suppRun(): number {
  const s = ctx.get();
  return runOf(ctx.today(), (d) => { const due = s.supps.filter((x) => daily(x) && x.start <= d), log = s.suppLog[d] ?? []; return due.length > 0 && due.every((x) => log.includes(x.id)); });
}

/** "5 g, cu o masă, oricând, zilnic". The active ingredient is left out when the name of the product already says it. */
function suppLine(x: Supp): string {
  const said = plain(`${x.product} ${x.brand}`).includes(plain(x.ingredient));
  return [said ? '' : x.ingredient, x.serving, x.time, x.freq].map((t) => t.trim()).filter(Boolean).map((t, i) => (i ? midway(t) : t)).join(', ');
}

function supp() {
  const s = ctx.get();
  const taken = takenToday();
  const issues = analyseStack(s.supps);
  const streak = suppRun();
  return `${back()}${head('Suplimentele mele', 'Bifezi ce ai luat, aplicația ține ziua și verifică combinațiile.')}
  ${s.supps.length ? `<section class="card"><p class="big"><b data-taken>${taken.length}</b>din ${s.supps.length} luate azi</p>${streak > 1 ? `<p class="hint">${streak} ${de(streak)}zile la rând cu tot ce iei zilnic.</p>` : ''}
    <div class="list">${s.supps.map((x) => `<div class="sup" data-key="su:${x.id}"><label class="check"><input type="checkbox" data-take="${x.id}" ${taken.includes(x) ? 'checked' : ''}><span><b>${esc([x.product, x.brand].filter(Boolean).join(', '))}</b><small>${esc(suppLine(x))}</small></span></label><button class="xs" data-f="delsup" data-v="${x.id}" aria-label="Șterge ${esc(x.product)}">${ic('close')}</button></div>`).join('')}</div></section>` : ''}
  ${issues.map((i) => `<p class="${i.level === 'warn' ? 'warn' : 'hint'}">${esc(i.text.replace(/^\p{Ll}/u, (c) => c.toUpperCase()))}</p>`).join('')}
  <details class="card" ${s.supps.length ? '' : 'open'}><summary><b>Adaugă un supliment</b></summary><form id="suf">
    ${[['product', 'Produs'], ['brand', 'Marcă'], ['ingredient', 'Ingredient activ'], ['serving', 'Porție'], ['time', 'Când'], ['freq', 'Frecvență'], ['notes', 'Note']].map(([k, l]) => `<label class="field">${l}<input name="${k}" ${k === 'product' || k === 'ingredient' ? 'required' : ''}></label>`).join('')}
    <label class="field">Cantitate pe zi, mg<input name="mgPerDay" type="text" inputmode="decimal" value="0"></label><button class="primary wide">Salvează</button></form></details>
  ${stackCard()}
  ${sect('Ce spun dovezile')}
  <div class="folds">${EVIDENCE.map((e) => `<details class="sub"><summary>${esc(e.name)}<small>${e.strength}</small></summary><p>${esc(e.purpose)}</p>${[[e.strength === 'Doar la deficit' || e.name === 'Omega-3' ? 'Doză și limită' : 'Doze studiate', e.dose], ['Moment', e.timing], ['Efecte adverse', e.effects], ['Contraindicații', e.contra], ['Interacțiuni', e.interactions]].map(([a, b]) => `<p><b>${a}.</b> ${esc(b)}</p>`).join('')}<p class="hint">Alege produse testate de terți, de exemplu Informed Sport sau NSF. Surse: ${esc(e.refs)}.</p></details>`).join('')}</div>
  <section class="card"><h2>De evitat</h2>${AVOID.map(([a, b]) => `<p><b>${a}.</b> ${esc(b)}</p>`).join('')}</section>
  <p class="sp-legal">Informații generale, nu sfat medical.</p>`;
}

function micro() {
  const s = ctx.get();
  const today = ctx.today();
  // the mean is of whole days: today counts only until there is one before it
  const has = (d: string) => dayMeals(s, d).flat().length > 0;
  const past = microWeek ? Array.from({ length: 7 }, (_, i) => addDays(today, -1 - i)).filter(has) : [];
  const logged = past.length ? past : [today].filter(has);
  const entries: MicroEntry[] = logged.flatMap((d) => dayMeals(s, d).flat());
  const t = microTotals(entries);
  const n = logged.length || 1;
  const row = (m: (typeof MICROS)[number]) => {
    const v = t.total[m.key];
    const ref = m.ref(s.profile?.sex ?? 'm', s.profile?.age ?? 30);
    if (v == null) return '';
    const val = v / n, cov = t.coverage(m.key);
    const pct = val / ref;
    return `<details class="mic"><summary><span>${m.name}</span><i class="track"><u data-bar="m-${m.key}" data-to="${Math.min(1, pct).toFixed(3)}"></u></i><em>${Math.round(pct * 100)}%</em></summary>
      <p class="hint">${val.toLocaleString('ro-RO', { maximumFractionDigits: val < 10 ? 1 : 0 })} ${m.unit} din referința de ${ref.toLocaleString('ro-RO')} ${m.unit}${m.limit ? '. E o limită, nu o țintă' : ''}. Date pentru ${Math.round(cov * 100)}% din calorii, deci valoarea reală poate fi mai mare. Surse: ${esc(m.sources)}.</p></details>`;
  };
  const part = (title: string, group: 'v' | 'm') => { const rows = MICROS.filter((m) => m.group === group).map(row).join(''); return rows ? `<section class="card"><h2>${title}</h2><div class="list mics">${rows}</div></section>` : ''; };
  const none = MICROS.filter((m) => t.total[m.key] == null);
  return `${back()}${head('Micronutrienți', 'Estimări din alimentele notate. Nu arată o carență.')}
  <div class="seg"><button data-f="mic" data-v="0" class="${microWeek ? '' : 'on'}">Azi</button><button data-f="mic" data-v="1" class="${microWeek ? 'on' : ''}">Media pe 7 zile</button></div>
  ${entries.length ? `${part('Vitamine', 'v')}${part('Minerale', 'm')}${none.length ? `<details class="card"><summary><b>Fără date încă</b><small>${none.length}</small></summary><p class="hint">Niciun aliment notat nu are aceste valori în bază. Unde se găsesc:</p><ul class="labs-n">${none.map((m) => `<li><b>${m.name}</b><small>${esc(m.sources)}</small></li>`).join('')}</ul></details>` : ''}` : '<section class="card"><h2>Încă nimic notat</h2><p>Notează alimente ca să apară datele. Valorile lipsă nu sunt tratate ca zero.</p><button class="primary wide" data-tab="azi">Mergi la Acasă</button></section>'}
  <p class="hint">Iodul lipsește din baza principală de alimente, deci nu e calculat. Produsele de marcă și alimentele manuale nu au micronutrienți.</p>`;
}

/** The days of a week that are over; of the training, only what the log knows about. */
function factsFor(week: string): DayFacts[] {
  const s = ctx.get(), today = ctx.today();
  const t = training(), { days } = fuelWeek(week, t);
  return days.filter((x) => x.date < today).map(({ date, demand }) => {
    const sum = totals(dayMeals(s, date));
    const p = dayRating(date, t);
    const f = dayFuel(date);
    return { date, kcal: sum.kcal, p: sum.p, c: sum.c, f: sum.f, fiber: sum.fiber, tKcal: f.kcal, tP: f.p, tC: f.c, demand, plannedSessions: p.known ? p.planned.filter((x) => x.min > 0).length : 0, doneSessions: p.known ? p.done.length : 0, water: waterOn(date), suppsTaken: (s.suppLog[date] ?? []).length, fastKept: s.fast.log[date] ?? null };
  });
}

/** How many weeks back a report can still be made, for the ones in which this screen was not opened. */
const REPORT_WEEKS = 8;

/** A report for each finished week with something in it. The last one is made again: a Sunday is often noted on Monday. */
function makeReports() {
  const s = ctx.get(), monday = mondayOf(ctx.today());
  const weights = finishedWeeks(s.weights, ctx.today());
  const avg = (week: string) => weights.find((x) => x.start === week)?.avg ?? null;
  let changed = false;
  for (let k = 1; k <= REPORT_WEEKS; k++) {
    const week = addDays(monday, -7 * k), days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
    // without a target kept from that week there is nothing true to compare with
    if (k > 1 && (s.reports[week] || !days.some((d) => s.fuel.snap[d]))) continue;
    if (!days.some((d) => dayMeals(s, d).flat().length || s.weights[d])) continue;
    const r = buildReport(week, factsFor(week), avg(week), avg(addDays(week, -7)), s.checkins[week]?.waist ?? null);
    if (JSON.stringify(r) === JSON.stringify(s.reports[week])) continue;
    s.reports[week] = r;
    changed = true;
  }
  if (changed) ctx.commit();
}

function report() {
  makeReports();
  const s = ctx.get();
  const today = ctx.today();
  const current = buildReport(mondayOf(today), factsFor(mondayOf(today)), null, null, null);
  const list = Object.values(s.reports).sort((a, b) => b.week.localeCompare(a.week));
  const card = (r: typeof current, title: string, open: boolean) => `<details class="card" ${open ? 'open' : ''}><summary><b>${esc(title)}</b></summary>
    <div class="stats"><div><b>${n0(r.avg.kcal)}</b><span>kcal pe zi, din ${n0(r.target.kcal)}</span></div><div><b>${r.avg.p}</b><span>g proteine din ${r.target.p}</span></div><div><b>${r.avg.c}</b><span>g carbo</span></div><div><b>${r.avg.f}</b><span>g grăsimi</span></div></div>
    <div class="tally">${LEVELS.map((l) => `<div>${lvl(l)}<b>${r.demand[l]}</b><span>${SHORT[l]}</span></div>`).join('')}${r.planned || r.done ? `<div>${ic('check')}<b>${r.done}<small>/${r.planned}</small></b><span>Sesiuni</span></div>` : ''}</div>
    <div class="line"><span>Zile notate</span><b>${r.logged} din ${r.days ?? 7}</b></div><div class="line"><span>Fibre, medie</span><b>${nb(r.avg.fiber, 'g')}</b></div>
    ${r.carbFit != null ? `<div class="line"><span>Zile la ±15% de ținta de carbo</span><b>${r.carbFit}%</b></div>` : ''}
    <div class="line"><span>Lichide, medie</span><b>${r.avg.water ? nb(n0(r.avg.water), 'ml') : 'nenotat'}</b></div>
    <div class="line"><span>Zile cu suplimente bifate</span><b>${r.suppDays}</b></div>
    ${r.fastKnown ? `<div class="line"><span>Post respectat</span><b>${r.fastKept} din ${r.fastKnown}</b></div>` : ''}
    ${r.weight != null ? `<div class="line"><span>Greutate medie</span><b>${nb(n1(r.weight), 'kg')}${r.weightChange != null ? ` (${signed(r.weightChange)})` : ''}</b></div>` : ''}
    ${r.waist != null ? `<div class="line"><span>Talie</span><b>${nb(n1(r.waist), 'cm')}</b></div>` : ''}
    ${r.recs.map((x) => `<p class="coach">${esc(x)}</p>`).join('')}</details>`;
  return `${back()}${head('Raport', 'Doar date salvate de tine. Legăturile dintre cifre nu dovedesc o cauză.')}
  ${current.days ? card(current, 'Săptămâna curentă, zilele încheiate', true) : '<section class="card"><h2>Săptămâna curentă</h2><p>A început azi. Mediile apar de mâine, după prima zi încheiată.</p></section>'}${list.map((r) => card(r, `Săptămâna din ${new Date(`${r.week}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' })}`, false)).join('')}`;
}

export function fuelHtml() {
  const out = { home, carbs: carbsHtml, meals, water, supp, micro, report, recovery, data: dataHtml, labs: () => labsHtml(back(), head('Analize', 'Rezultatele tale, cu data. Interpretarea rămâne la medic.')) }[sub]();
  return out;
}

function openSwap(mi: number, ii: number) {
  const s = ctx.get();
  const meal = s.fuel.plan[mealDay]?.[mi], it = meal?.items[ii];
  if (!meal || !it) return;
  const alt = swaps(meal, ii, kitchen(), s.fuel.prefs, pantry.map);
  ctx.open(`<h2>Schimbă ${esc(midway(pantry.map.get(it.foodId)?.name ?? ''))}</h2><p class="hint">Masa se recalculează ca să păstreze macronutrienții.</p>${alt.map((f) => { const after = substitute(meal, ii, f, pantry.map).items.find((x) => x.foodId === f.id); return `<button class="row" data-f="swgo" data-m="${mi}" data-i="${ii}" data-v="${f.id}"><span><b>${esc(f.name)}</b><small>${f.source === 'mine' ? 'Alimentul tău. ' : ''}P ${n0(f.p)}, C ${n0(f.c)}, G ${n0(f.f)} la 100 g</small></span><em>${after ? nb(n0(after.g), 'g') : ''}<small>în masă</small></em></button>`; }).join('') || '<p class="hint">Nicio variantă care să respecte regulile mesei și preferințele tale.</p>'}`);
}

const entriesOf = (m: Meal) => m.items.flatMap((it) => { const f = pantry.map.get(it.foodId); return f ? [entryFrom(f, it.g)] : []; });

/** After a logged meal changed: the journal and the remaining targets follow. False when it cannot be matched. */
function syncLog(date: string, meal: Meal, mi: number, next: ReturnType<typeof entriesOf>): boolean {
  const s = ctx.get();
  const days = relog(dayMeals(s, date), meal.id, next, slotsIn(date, s.fuel.plan[date] ?? [])[mi] ?? 0, meal.done);
  if (!days) { ctx.toast('Masa vine dintr-o versiune mai veche. Schimb-o de pe Acasă.'); return false; }
  s.days[date] = days;
  return true;
}

/** The foods, or a word about why nothing can be done without them. */
const withFoods = () => loadPantry().then(() => true, () => { ctx.toast('Baza de alimente nu s-a încărcat. Verifică internetul.'); return false; });

/** Logs a planned meal in one tap, from Azi or from the plan, and the toast can take it back. */
export async function eatPlanned(date: string, mi: number) {
  if (!await withFoods()) return;
  const s = ctx.get();
  const meal = s.fuel.plan[date]?.[mi];
  if (!meal || !syncLog(date, { ...meal, done: false }, mi, entriesOf(meal))) return;
  meal.done = true;
  ctx.commit(); ctx.render();
  ctx.toast(`${meal.name} notată.`, () => { if (syncLog(date, meal, mi, [])) meal.done = false; ctx.commit(); ctx.render(); });
}

/** Takes an eaten planned meal back out of the journal, from Azi as well as from the plan; the toast puts it back. */
export function uneatPlanned(date: string, mi: number) {
  const s = ctx.get();
  const meal = s.fuel.plan[date]?.[mi];
  if (!meal?.done) return;
  const before = s.days[date];
  // its food may already have been deleted by hand: then only the mark goes
  const logged = dayMeals(s, date).some((l) => l.some((e) => e.from === meal.id));
  if (logged && !syncLog(date, meal, mi, [])) return;
  meal.done = false;
  ctx.commit(); ctx.render();
  ctx.toast(`${meal.name} scoasă din jurnal.`, () => { if (before) s.days[date] = before; meal.done = true; ctx.commit(); ctx.render(); });
}

/** Builds the day's meals, for Azi as well as for the plan. */
export async function generateToday(date: string) {
  await loadPantry();
  mealDay = date;
  remake([date], 'Meniul zilei e gata.');
  ctx.commit(); ctx.render();
}

/** Puts a chosen meal on the day, in its slot. On a day with a menu the meals not eaten yet share what is left; on any
 *  other it stands alone. */
function placeMeal(date: string, meal: Meal) {
  const s = ctx.get(), whole = hasMenu(date);
  const list = s.fuel.plan[date] ?? (whole ? genDay(date, seedOn(date)) : []);
  const same = meal.snack ? undefined : list.find((m) => m.tag === meal.tag && !m.done);
  s.fuel.plan[date] = same ? list.map((m) => (m === same ? { ...meal, id: same.id, keep: true } : m)) : [...list, meal.snack ? meal : { ...meal, keep: true }];
  if (whole) putDay(date, fillDay(date));
}

/** The day whole again: its dishes stay, a missing meal is added, and the amounts land on the target. */
const fillDay = (date: string) => {
  const f = ctx.get().fuel;
  return reframe(f.plan[date] ?? [], mealTarget(date), mealSlots(date), kitchen(), f.prefs, seedOn(date), { recent: nearby(date, f.plan), focus: weekFocus(date) });
};

/** Changes the meals of one or more days, with a way back. */
function rewrite(dates: string[], said: string, apply: () => void) {
  const f = ctx.get().fuel;
  const before = dates.map((d) => ({ d, list: f.plan[d], made: f.made[d] }));
  apply();
  ctx.toast(said, () => {
    for (const x of before) {
      if (x.list) f.plan[x.d] = x.list; else delete f.plan[x.d];
      if (x.made) f.made[x.d] = x.made; else delete f.made[x.d];
    }
    ctx.commit(); ctx.render();
  });
}

/** Writes other meals on one or more days. */
const remake = (dates: string[], said: string, make = (d: string, i: number) => genDay(d, (Date.now() + i * 3) % 97)) =>
  rewrite(dates, said, () => dates.forEach((d, i) => putDay(d, make(d, i))));

async function openTiming(date: string, kind: 'pre' | 'post' | 'snack') {
  if (!await withFoods()) return;
  const s = ctx.get();
  const t = timingFor(date);
  const slot = kind === 'post' ? t.post : t.pre;
  if (!slot) return;
  const tag = kind === 'post' ? 'După antrenament' : kind === 'snack' ? 'Gustare înainte de antrenament' : 'Înainte de antrenament';
  const [h = 0, m = 0] = t.start.split(':').map(Number);
  const time = kind === 'snack' ? (t.pre?.snackTime ?? toTime(h * 60 + m - 45)) : slot.mealTime;
  pending = kind === 'snack' ? snackOptions(t.pre?.snackC || Math.min(30, Math.round(slot.c * 0.5)), kitchen(), s.fuel.prefs, time, tag) : mealOptions({ p: slot.p, c: slot.c, f: slot.f }, kitchen(), s.fuel.prefs, time, tag, Date.now() % 97);
  ctx.open(`<h2>${esc(tag)}</h2><p class="hint">Din baza de alimente, cu valorile ei reale.${hasMenu(date) ? ' Mesele rămase se ajustează ca ziua să iasă pe țintă.' : ''}</p>${pending.map((o, k) => { const g = macros(o.items, pantry.map); return `<button class="row" data-f="tplace" data-d="${date}" data-v="${k}"><span><b>${esc(o.name)}</b><small>${o.items.map((it) => `${nb(n0(it.g), 'g')} ${esc(pantry.map.get(it.foodId)?.name ?? '')}`).join(', ')}</small></span><em>${nb(n0(g.kcal), 'kcal')}<small>${nb(n0(g.c), 'g')} carbo</small></em></button>`; }).join('') || '<p class="hint">Nicio variantă pentru preferințele tale.</p>'}`);
}

/** Actions that only touch how Carb Cycling is shown or configured. */
function carbAction(a: string, el: HTMLElement): boolean {
  const s = ctx.get();
  const d = el.dataset;
  const v = d['v'] ?? '';
  const change = () => { s.fuel.sig = ''; notice.text = ''; ctx.commit(); ctx.render(); return true; };
  if (a === 'cv') { openCarbs(v as View); ctx.render(); scrollTo(0, 0); return true; }
  if (a === 'dd') { cv.detail = v; if (v) cv.pick = v; ctx.render(); scrollTo(0, 0); return true; }
  if (a === 'wk') { cv.week += Number(v); ctx.render(); return true; }
  if (a === 'wpick') { cv.pick = v; ctx.render(); return true; }
  if (a === 'tday') { cv.tday = v; ctx.render(); return true; }
  if (a === 'tgo') { cv.tday = v; openCarbs('timing'); ctx.render(); scrollTo(0, 0); return true; }
  if (a === 'ov') { if (v) s.fuel.overrides[d['d']!] = v as Demand; else delete s.fuel.overrides[d['d']!]; return change(); }
  if (a === 'cmode') { s.fuel.mode = v as 'auto' | 'manual'; return change(); }
  if (a === 'sens') { s.fuel.sensitivity = Number(v); return change(); }
  if (a === 'tol') { s.fuel.tolerance = v as Tolerance; ctx.commit(); ctx.render(); return true; }
  if (a === 'cancel') {
    const date = d['d']!, list = s.fuel.cancelled[date] ?? [];
    s.fuel.cancelled[date] = list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
    return change();
  }
  if (a === 'fb') { const date = d['d']!; (s.fuel.feedback[date] ??= {} as Feedback)[d['k'] as FeedbackKey] = Number(v); ctx.commit(); ctx.render(); return true; }
  if (a === 'acc') {
    const act = insights(ratedDays(), s.fuel.factors).find((x) => x.id === v)?.action;
    if (act?.kind === 'factor') s.fuel.factors[act.demand] = Math.round((s.fuel.factors[act.demand] + act.delta) * 100) / 100;
    if (act?.kind === 'tolerance') s.fuel.tolerance = 'low';
    ctx.toast('Aplicat pentru zilele următoare.');
    return change();
  }
  if (a === 'crst') { s.fuel.factors = { ...DEFAULT_FACTORS }; s.fuel.limits = { ...DEFAULT_LIMITS }; s.fuel.weights = { ...DEFAULT_WEIGHTS }; s.fuel.sensitivity = 1; s.fuel.boxStrength = true; return change(); }
  return false;
}

function openOptions(mi: number) {
  const s = ctx.get();
  const m = s.fuel.plan[mealDay]![mi]!;
  const g = macros(m.items, pantry.map);
  pending = mealOptions(g, kitchen(), s.fuel.prefs, m.time, m.tag, Date.now() % 97, tplOf(m), !!m.work).map((x) => (m.work ? { ...x, work: true } : x));
  ctx.open(`<h2>${esc(m.tag || 'Alte variante')}</h2><p class="hint">Aceiași macronutrienți, alte alimente.</p>${pending.map((o, k) => { const t = macros(o.items, pantry.map); return `<button class="row" data-f="optgo" data-m="${mi}" data-v="${k}"><span><b>${esc(o.name)}</b><small>${o.items.map((it) => `${nb(n0(it.g), 'g')} ${esc(pantry.map.get(it.foodId)?.name ?? '')}`).join(', ')}</small></span><em>${nb(n0(t.kcal), 'kcal')}<small>${nb(n0(t.c), 'g')} carbo</small></em></button>`; }).join('') || '<p class="hint">Nicio variantă pentru preferințele tale.</p>'}`);
}

/** Through the phone's share sheet when it has one, else to the clipboard. */
async function shareShop() {
  const { days, list, done } = shopNow();
  const text = shopText(days, list, done);
  if (!list.some((x) => !done.includes(x.key))) { ctx.toast('Ai bifat tot.'); return; }
  try {
    if (navigator.share) { await navigator.share({ title: 'Lista de cumpărături', text }); return; }
  } catch (e) { if ((e as Error).name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); ctx.toast('Lista e copiată. O lipești unde vrei.'); }
  catch { ctx.toast('Telefonul n-a lăsat copierea.'); }
}

/** The pack on the shelf for one item of the shopping list: the user's correction stays saved (Fuel.packs). */
function openPack(key: string) {
  const s = ctx.get();
  const std = Object.values(BUY).find((b) => b.name === key) ?? null;
  const mine = s.custom.find((f) => f.name === key);
  const unit = std?.unit ?? 'g';
  const cur = s.fuel.packs[key] ?? std?.pack ?? mine?.pack ?? 0;
  ctx.open(`<h2>${esc(key)}</h2><p class="hint">${std ? `Standard: ${esc(std.label)}.` : 'Fără pachet standard.'} Scrie cât are pachetul pe care îl cumperi${unit === 'buc' ? ', în bucăți' : unit === 'ml' ? ', în ml' : ', în grame'}; 0 = la kilogram.</p>
    <form id="pkf"><label class="field">Pachetul<input name="pack" type="text" inputmode="numeric" value="${cur}" autocomplete="off"></label><button class="primary wide">Salvează</button></form>
    ${s.fuel.packs[key] != null ? '<button class="ghost wide" data-f="packreset" data-v="' + esc(key) + '">Revino la standard</button>' : ''}`, esc(key));
  const form = document.querySelector<HTMLFormElement>('#pkf');
  if (form) form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const typed = new FormData(form).get('pack'), n = Math.round(unit === 'buc' ? parseNum(typed) : parseAmount(typed));
    if (!(n >= 0)) { ctx.toast('Scrie un număr.'); return; }
    s.fuel.packs[key] = n; shopOpen = true; ctx.commit(); ctx.close(); ctx.render(); ctx.toast('Pachet salvat.');
  });
}

export function drink(ml: number) {
  const s = ctx.get();
  const today = ctx.today();
  const item = { id: crypto.randomUUID(), time: nowTime(), ml, kind: dk };
  (s.drinks[today] ??= []).push(item);
  return item;
}

export function fuelAction(el: HTMLElement): boolean {
  const a = el.dataset['f'];
  if (!a) return false;
  const s = ctx.get();
  const d = el.dataset;
  const v = d['v'] ?? '';
  const mi = Number(d['m']);
  const plan = s.fuel.plan[mealDay] ?? [];
  const meal = plan[mi];
  if (a === 'sub') {
    if (v === 'carbs') openCarbs('week');
    fuelOpen(subOf(v) ?? 'home'); notice.text = sub === 'carbs' ? notice.text : ''; ctx.render(); scrollTo(0, 0);
    return true;
  }
  if (carbAction(a, el)) return true;
  if (a === 'dayopen') { openDay(v); return true; }
  if (a === 'topt') { void openTiming(d['d']!, v as 'pre' | 'post' | 'snack'); return true; }
  if (a === 'tplace') { placeMeal(d['d']!, pending[Number(v)]!); ctx.close(); ctx.toast('Masa e în planul de mese.'); }
  if (a === 'retry') { pantry.failed = false; }
  if (a === 'mday') mealDay = v;
  if (a === 'dxon') { const date = d['d']!; s.fuel.dextrinDays[date] = v === '1'; replan([date]); ctx.toast(v === '1' ? 'Dextrina e pornită: mesele lasă loc carbohidraților ei.' : 'Dextrina e oprită: carbohidrații ei trec în mese.'); }
  if (a === 'shift' || a === 'shiftw') {
    const date = d['d']!;
    const week = a === 'shift' ? [date] : Array.from({ length: 7 }, (_, i) => addDays(mondayOf(date), i));
    for (const x of week) {
      if (a === 'shiftw' && v && s.fuel.shifts[x] === 'off') continue;
      if (!v || (a === 'shift' && s.fuel.shifts[x] === v)) delete s.fuel.shifts[x]; else s.fuel.shifts[x] = v as Shift;
    }
    replan(week);
  }
  if (a === 'mwk') { mealWeek = Number(v); mealDay = ''; }
  if (a === 'gen') remake([mealDay], plan.length && hasMenu(mealDay) ? 'Meniu nou pentru ziua asta.' : 'Meniul zilei e gata.');
  if (a === 'clear') rewrite([mealDay], 'Am golit ziua.', () => { s.fuel.plan[mealDay] = plan.filter((m) => m.done); delete s.fuel.made[mealDay]; });
  if (a === 'fill') remake([mealDay], 'Ziua e din nou pe țintă.', fillDay);
  if (a === 'genw') { const m = addDays(mondayOf(ctx.today()), mealWeek * 7); remake(Array.from({ length: 7 }, (_, i) => addDays(m, i)).filter((x) => x >= ctx.today()), 'Meniul e gata pentru toată săptămâna.'); }
  // 2026-11-28: the month's shifts from a photo of the roster (screens/roster.ts); the meals of those days follow
  if (a === 'roster') { openRoster((dates) => { replan(dates); ctx.commit(); ctx.render(); }); return true; }
  if (a === 'sw') { openSwap(mi, Number(d['i'])); return true; }
  if (a === 'opts') { openOptions(mi); return true; }
  if (a === 'swgo') {
    const next = { ...substitute(meal!, Number(d['i']), pantry.map.get(v)!, pantry.map), keep: true };
    if (meal!.done && !syncLog(mealDay, next, mi, entriesOf(next))) return true;
    plan[mi] = next; ctx.close();
  }
  if (a === 'optgo') {
    const next = { ...pending[Number(v)]!, id: meal!.id, done: meal!.done, keep: true };
    if (meal!.done && !syncLog(mealDay, next, mi, entriesOf(next))) return true;
    plan[mi] = next; ctx.close();
  }
  if (a === 'rm') {
    const day = mealDay, eaten = s.days[day], list = [...plan], made = s.fuel.made[day];
    if (meal!.done && !syncLog(day, meal!, mi, [])) return true;
    plan.splice(mi, 1);
    endMenu(day);
    ctx.toast('Masă scoasă.', () => { s.fuel.plan[day] = list; if (made) s.fuel.made[day] = made; if (eaten) s.days[day] = eaten; ctx.commit(); ctx.render(); });
  }
  if (a === 'move') {
    const m = mondayOf(ctx.today());
    ctx.open(`<h2>Mută pe</h2>${Array.from({ length: 14 }, (_, i) => addDays(m, i)).filter((x) => x !== mealDay && x >= ctx.today()).map((x) => `<button class="row" data-f="movego" data-m="${mi}" data-v="${x}"><span><b class="cap">${esc(dayLong(x))}</b></span></button>`).join('')}`);
    return true;
  }
  if (a === 'movego' && meal) {
    const from = mealDay;
    ctx.close();
    rewrite([from, v], 'Masă mutată. Vezi totalurile zilei.', () => {
      s.fuel.plan[from] = plan.filter((m) => m !== meal);
      s.fuel.plan[v] = [...(s.fuel.plan[v] ?? []), { ...meal, keep: true }];
      endMenu(from);
    });
  }
  if (a === 'eat') { justDone = meal?.id ?? ''; void eatPlanned(mealDay, mi); setTimeout(() => { justDone = ''; }, 1500); return true; }
  if (a === 'uneat') { uneatPlanned(mealDay, mi); return true; }
  if (a === 'drink') { const item = drink(Number(v)); ctx.commit(); ctx.render(); ctx.toast(`Am notat ${item.ml} ml.`, () => { s.drinks[ctx.today()] = (s.drinks[ctx.today()] ?? []).filter((x) => x.id !== item.id); ctx.commit(); ctx.render(); }); return true; }
  if (a === 'dk') dk = v;
  if (a === 'undrink') s.drinks[ctx.today()] = (s.drinks[ctx.today()] ?? []).filter((x) => x.id !== v);
  if (a === 'delsweat') {
    const list = s.sweat;
    s.sweat = s.sweat.filter((x) => x.id !== v);
    ctx.toast('Test șters.', () => { s.sweat = list; ctx.commit(); ctx.render(); });
  }
  if (a === 'delsup') {
    const list = s.supps;
    s.supps = s.supps.filter((x) => x.id !== v);
    ctx.toast('Supliment șters.', () => { s.supps = list; ctx.commit(); ctx.render(); });
  }
  if (a === 'mic') microWeek = v === '1';
  if (a === 'pack') { openPack(v); return true; }
  if (a === 'shopshare') { void shareShop(); return true; }
  if (a === 'shopclear') { delete s.fuel.shopTicks[shopNow().monday]; shopOpen = true; }
  if (a === 'packreset') { delete s.fuel.packs[v]; shopOpen = true; ctx.close(); }
  ctx.commit(); ctx.render();
  return true;
}

let reminder = 0;
let reminderEvery = 0;

/** A page cannot call `new Notification` on a phone; the service worker can. Falls back to a toast. */
function remind() {
  const body = 'E momentul să bei 250 ml de apă.';
  if ('Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.ready.then((r) => r.showNotification('Hidratare', { body })).catch(() => ctx.toast(body));
  } else ctx.toast(body);
}

function keepReminder(every: number) {
  if (every === reminderEvery) return;
  reminderEvery = every;
  clearInterval(reminder);
  if (every > 0) reminder = window.setInterval(remind, every * 60000);
}

export function fuelBind() {
  const s = ctx.get();
  const on = (sel: string, fn: (i: HTMLInputElement) => void) => document.querySelector<HTMLInputElement>(sel)?.addEventListener('change', (ev) => fn(ev.target as HTMLInputElement));
  const save = () => { ctx.commit(); ctx.render(); };
  const flag = (id: string, fn: (on: boolean) => void) => on(id, (i) => { fn(i.checked); s.fuel.sig = ''; save(); });
  flag('#csync', (v) => { s.fuel.sync = v; });
  flag('#cbox', (v) => { s.fuel.boxStrength = v; });
  flag('#cpre', (v) => { s.fuel.prefuel = v; });
  on('#cintra', (i) => { s.fuel.intra = i.checked; save(); });
  on('#cdex', (i) => { s.fuel.dextrin = i.checked; save(); });
  on('#pregap', (i) => { s.fuel.preGap = Math.min(240, Math.max(0, Math.round(parseNum(i.value)) || 0)); save(); });
  on('#frpe', (i) => { (s.fuel.feedback[i.dataset['d']!] ??= {} as Feedback).rpe = Number(i.value); save(); });
  document.querySelectorAll<HTMLInputElement>('[data-weight]').forEach((i) => i.addEventListener('change', () => { s.fuel.weights[i.dataset['weight'] as keyof typeof s.fuel.weights] = Math.min(1.5, Math.max(0, parseNum(i.value) || 0)); s.fuel.sig = ''; save(); }));
  document.querySelectorAll<HTMLInputElement>('[data-time]').forEach((i) => i.addEventListener('change', () => { s.fuel.times[Number(i.dataset['time'])] = i.value; save(); }));
  on('#thour', (i) => { s.fuel.trainingHour = i.value || '17:00'; save(); });
  document.querySelectorAll<HTMLInputElement>('[data-shdef]').forEach((i) => i.addEventListener('change', () => {
    const [k, field] = i.dataset['shdef']!.split(':') as [Shift, 'wake' | 'train'];
    if (!i.value) return;
    s.fuel.shiftDefs = { ...structuredClone(DEFAULT_SHIFTS), ...s.fuel.shiftDefs };
    s.fuel.shiftDefs[k] = { ...DEFAULT_SHIFTS[k], ...s.fuel.shiftDefs[k], [field]: i.value };
    replan(Object.keys(s.fuel.shifts).filter((x) => s.fuel.shifts[x] === k));
    save();
  }));
  document.querySelectorAll<HTMLInputElement>('[data-limit]').forEach((i) => i.addEventListener('change', () => { s.fuel.limits[i.dataset['limit'] as 'high' | 'moderate'] = Math.max(5, parseNum(i.value) || 0); save(); }));
  document.querySelectorAll<HTMLDetailsElement>('details.mealc').forEach((m) => m.addEventListener('toggle', () => { if (m.open) openMeals.add(m.dataset['id']!); else openMeals.delete(m.dataset['id']!); }));
  on('#mlkg', (i) => {
    const v = parseNum(i.value);
    if (v >= 15 && v <= 60) s.waterMlKg = v; else ctx.toast('Scrie între 15 și 60 ml pe kg. Ghidul general e 35.');
    save();
  });
  on('#rem', (i) => { const v = Math.round(parseNum(i.value)) || 0; s.remindMin = v > 0 ? Math.min(480, Math.max(10, v)) : 0; save(); if (s.remindMin && 'Notification' in window) void Notification.requestPermission(); });
  document.querySelectorAll<HTMLInputElement>('[data-factor]').forEach((i) => i.addEventListener('change', () => { s.fuel.factors[i.dataset['factor'] as Demand] = Math.min(2, Math.max(0.3, parseNum(i.value) || 1)); save(); }));
  document.querySelectorAll<HTMLInputElement>('[data-shop]').forEach((i) => i.addEventListener('change', () => { const id = i.dataset['shop'] ?? '', { monday, done } = shopNow(); s.fuel.shopTicks[monday] = i.checked ? [...done, id] : done.filter((x) => x !== id); i.closest('.shop')?.classList.toggle('done', i.checked); ctx.commit(); }));
  const shopBox = document.querySelector<HTMLDetailsElement>('#shopc'), shiftBox = document.querySelector<HTMLDetailsElement>('#shiftc');
  shopBox?.addEventListener('toggle', () => { shopOpen = shopBox.open; });
  shiftBox?.addEventListener('toggle', () => { shiftOpen = shiftBox.open; });
  document.querySelectorAll<HTMLInputElement>('[data-take]').forEach((i) => i.addEventListener('change', () => { const t = ctx.today(); const list = s.suppLog[t] ?? []; s.suppLog[t] = i.checked ? [...list, i.dataset['take']!] : list.filter((x) => x !== i.dataset['take']); ctx.commit(); const n = document.querySelector('[data-taken]'); if (n) n.textContent = String(takenToday().length); }));
  /** `fn` gives false when what was typed cannot be right: the form then stays as it is, to be corrected. */
  const form = (id: string, fn: (d: FormData) => boolean | void) => { const el = document.querySelector<HTMLFormElement>(id); el?.addEventListener('submit', (ev) => { ev.preventDefault(); if (fn(new FormData(el)) !== false) save(); }); };
  form('#pf', (d) => {
    const f = s.fuel, today = ctx.today(), ahead = Object.keys(f.plan).filter((x) => x > today), auto = d.get('auto') === 'on';
    const off = !!f.prefs.auto && !auto && ahead.length > 0;
    f.prefs = { ...f.prefs, meals: Number(d.get('meals')) === 3 ? 3 : 4, exclude: String(d.get('exclude')), allergies: String(d.get('allergies')), maxCook: Math.min(240, Math.max(5, Math.round(parseNum(d.get('maxCook'))) || 30)), atWork: d.get('atWork') === 'on', auto };
    if (off) rewrite(ahead, 'Meniul nu se mai face singur. Am golit zilele următoare.', () => { clearAfter(today, f); });
    replan(daysPlanned());
    if (!off) ctx.toast(daysPlanned().length ? 'Preferințe salvate, iar mesele s-au potrivit cu ele.' : 'Preferințe salvate.');
  });
  form('#sf2', (d) => {
    const n = (k: string) => parseNum(d.get(k)) || 0;
    const test = { id: crypto.randomUUID(), date: ctx.today(), pre: n('pre'), post: n('post'), fluidL: n('fluidL'), urineL: n('urineL'), hours: n('hours'), note: String(d.get('note') ?? '') };
    const rate = sweatRate(test);
    // more than 4 l an hour nobody sweats: a number was typed wrong
    if (!(test.pre >= 35 && test.post >= 35) || rate == null || rate > 4) { ctx.toast('Verifică cele două greutăți, lichidele în litri și durata în ore.'); return false; }
    s.sweat.push(test);
    return true;
  });
  form('#suf', (d) => { const t = (k: string) => String(d.get(k) ?? ''); s.supps.push({ id: crypto.randomUUID(), product: t('product'), brand: t('brand'), ingredient: t('ingredient'), serving: t('serving'), mgPerDay: parseAmount(d.get('mgPerDay')) || 0, time: t('time'), freq: t('freq'), start: ctx.today(), notes: t('notes') }); });
  keepReminder(s.remindMin);
  bindMealDrag();
}

/* 2026-12-13, the FALCO brief ("drag and drop" in the planner): a meal dragged by its grip onto another meal of the day
   swaps the two (each keeps its hour, so the day's totals stay the same), or onto a day of the week moves it there,
   like "Mută pe". Eaten meals stay where they are; meals for the shift (cold, portable) only swap with each other. */
function bindMealDrag() {
  const s = ctx.get();
  const plan = s.fuel.plan[mealDay] ?? [];
  const today = ctx.today();
  const fits = (a: Meal, b: Meal) => !a.done && !b.done && !!a.work === !!b.work && !!a.snack === !!b.snack && a.tag === b.tag;
  document.querySelectorAll<HTMLElement>('.mdrag').forEach((h) => {
    h.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    h.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const card = h.closest<HTMLElement>('details.mealc');
      const from = Number(h.dataset['drag']);
      const meal = plan[from];
      if (!card || !meal) return;
      const x0 = e.clientX, y0 = e.clientY;
      let moved = false;
      let target: HTMLElement | null = null;
      try { h.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      const allowed = (t: HTMLElement) => {
        if (t.matches('.dayrow button')) { const v = t.dataset['v'] ?? ''; return v !== mealDay && v >= today; }
        const other = plan.find((x) => x.id === t.dataset['id']);
        return !!other && other !== meal && fits(meal, other);
      };
      const move = (ev: PointerEvent) => {
        const dx = ev.clientX - x0, dy = ev.clientY - y0;
        if (!moved && Math.hypot(dx, dy) < 6) return;
        if (!moved) { moved = true; card.classList.add('lift'); try { navigator.vibrate?.(15); } catch { /* iPhone */ } }
        card.style.transform = `translate(${dx}px, ${dy}px) scale(1.02)`;
        const under = document.elementFromPoint(ev.clientX, ev.clientY);
        const t = under?.closest<HTMLElement>('details.mealc, .dayrow button') ?? null;
        const ok = t && t !== card && allowed(t) ? t : null;
        if (ok !== target) { target?.classList.remove('drop'); target = ok; target?.classList.add('drop'); }
      };
      const up = () => {
        h.removeEventListener('pointermove', move);
        card.classList.remove('lift'); card.style.transform = '';
        target?.classList.remove('drop');
        if (moved && target) dropMeal(from, target);
      };
      h.addEventListener('pointermove', move);
      h.addEventListener('pointerup', up, { once: true });
      h.addEventListener('pointercancel', up, { once: true });
    });
  });
}

function dropMeal(from: number, target: HTMLElement) {
  const s = ctx.get();
  const plan = s.fuel.plan[mealDay] ?? [];
  const before = structuredClone({ plan: s.fuel.plan, made: s.fuel.made });
  const undo = () => { Object.assign(s.fuel, before); ctx.commit(); ctx.render(); };
  if (target.matches('.dayrow button')) {
    const day = target.dataset['v']!;
    const [m] = plan.splice(from, 1);
    if (!m) return;
    (s.fuel.plan[day] ??= []).push({ ...m, keep: true });
    endMenu(mealDay);
    ctx.commit(); ctx.render();
    ctx.toast(`${m.name} mutată pe ${dayShort(day)}. Vezi totalurile zilei.`, undo);
    return;
  }
  const to = plan.findIndex((x) => x.id === target.dataset['id']);
  const a = plan[from], b = plan[to];
  if (!a || !b) return;
  plan[from] = { ...a, name: b.name, steps: b.steps, items: b.items, base: b.base, keep: true };
  plan[to] = { ...b, name: a.name, steps: a.steps, items: a.items, base: a.base, keep: true };
  justDone = '';
  ctx.commit(); ctx.render();
  for (const id of [a.id, b.id]) document.querySelector(`details.mealc[data-id="${id}"]`)?.classList.add('swapped');
  ctx.toast(`Am schimbat ${a.time} cu ${b.time}. Totalul zilei rămâne același.`, undo);
}
