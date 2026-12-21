/* Azi: what kind of day this is, what is left, what comes next. Read in a hurry, often in a gym. */
import { dayBase, onClock } from '../logic/shift.ts';
import { pmSect } from './premium.ts';
import { foodArt } from './foodart.ts';
import { readinessLine } from './account.ts';
import { ctx, esc, n0, n1, nb, nowMinutes } from '../app.ts';
import type { DayTarget } from '../logic/calc.ts';
import type { Meal } from '../logic/mealplan.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { dayMeals, entryFrom, MEALS, totals } from '../logic/store.ts';
import { DEXTRIN } from '../logic/foods.ts';
import { dextrinHtml } from './carbmore.ts';
import { mealGoal } from '../logic/timing.ts';
import { nextMeal } from '../logic/today.ts';
import { CARB_LABEL, type Demand } from '../logic/training.ts';
import { fastChip } from './fast.ts';
import { eatPlanned, generateToday, prepHtml, uneatPlanned } from './fuel.ts';
import { openAdd } from './log.ts';
import { DAY_KIND, heroBand, icon, lvl } from './parts.ts';
import { dayFuel, fuelWeek, latestKg, loadPantry, mealSlots, notice, pantry, sessionsOn, timingFor, training, trainingTime } from './state.ts';
import { openWeigh } from './body.ts';
import { glp1Card } from './glp1.ts';
import { chance, dateRo, segments } from '../logic/goal.ts';
import { trendAlpha, weightTrend } from '../logic/trend.ts';
import { isPerfect, perfectCheck, perfectStreak, trophyShelf } from './show.ts';
import { chalTodayCard } from './challenge.ts';
import { openEntryEdit } from './entryedit.ts';
import { weeklyCard } from './weekly.ts';
import { nitrateTip, ruleOfDay } from '../logic/foodsci.ts';
import { fzAction, fzDaysSheet, type FalcoSlot } from './falco.ts';
import { nkActions, nkAdvice, nkDuo, nkFoodPage, nkHead, nkMeals, nkStep, nkSummary } from './kit.ts';

let date = '';
let seen = '';
const openRows = new Set<string>();
/** The meal the card shows when the user steps away from the next one (‹ ›); null follows the next meal. */
let pick: { date: string; i: number } | null = null;
/** Which way the meal card slides after ‹ ›, for one render. */
let slide = '';

export const currentDate = () => date || (date = ctx.today());

/** An app left open overnight: whoever was on today stays on today. True when the screen must change. */
export function followToday(): boolean {
  const now = ctx.today();
  const moved = !!seen && seen !== now && date === seen;
  if (moved) date = now;
  seen = now;
  return moved;
}

const demandOn = (d: string): Demand | null => {
  const s = ctx.get();
  return s.fuel.cycling ? fuelWeek(mondayOf(d)).days.find((x) => x.date === d)?.demand ?? null : null;
};

/** The class of the day, and in one breath the training behind it. */
/** The road plays its run from the start once per visit; every later redraw shows the runner where he is. */
let roadRan = false;
const kgs = (v: number) => n1(v).replace(/,0$/, '');

/**
 * The road to the final weight (2026-11-15, the user: the kilos to the goal cut into segments, and the chance of
 * getting there by the date). A living picture of the road with a gate at every stretch, the chance in big, the
 * segments under it. Without a goal it is the day's picture and a way to set one.
 */
function road() {
  const s = ctx.get();
  const g = s.goal;
  const today = ctx.today();
  if (!g) {
    return `${heroBand(DAY_KIND[(new Date(`${today}T12:00:00`).getDay() + 6) % 7]!)}
    <button class="road-set" data-tab="corp"><b>Setează ținta finală</b><span>Greutatea la care te oprești și data selecției: aplicația îți arată drumul pe segmente și șansele.</span></button>`;
  }
  const points = weightTrend(s.weights, trendAlpha(s.plan!.phase));
  const now = points.at(-1)?.trend ?? g.from;
  const segs = segments(g, now);
  const total = g.from - g.kg;
  const p = total > 0 ? Math.max(0, Math.min(1, (g.from - now) / total)) : 1;
  const planPace = s.plan!.phase === 'cut' ? (now * s.plan!.ratePct) / 100 : 0;
  const ch = chance(g, points, planPace, today);
  const cur = segs.findIndex((x) => x.done < 1);
  const marks = [kgs(g.from), ...segs.map((x) => kgs(x.to))];
  const intro = !roadRan && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  roadRan = true;
  const j = esc(JSON.stringify({ p, n: Math.max(1, segs.length), marks, intro }));
  const tone = ch.pct == null ? '' : ch.pct >= 70 ? 'ok' : ch.pct >= 40 ? 'mid' : 'low';
  const pct = ch.pct == null
    ? '<div class="road-pct"><b>—</b><span>Pune data selecției pe Corp și îți spun șansele.</span></div>'
    : `<div class="road-pct ${tone}"><b><span data-count="road-pct" data-to="${ch.pct}">${ch.pct}</span>%</b><span>șanse să ajungi la ${kgs(g.kg)} kg până pe ${esc(dateRo(ch.deadline!))}</span></div>`;
  const left = Math.max(0, now - g.kg);
  const segLine = cur < 0
    ? `Ai ajuns la ${kgs(g.kg)} kg. Toate cele ${segs.length} segmente sunt gata.`
    : `Segmentul ${cur + 1} din ${segs.length}: de la ${kgs(segs[cur]!.from)} la ${kgs(segs[cur]!.to)} kg, mai ai ${kgs(Math.max(0, now - segs[cur]!.to))} kg din el. În total ${kgs(left)} kg până la țintă.`;
  const why = ch.pct == null || ch.need == null
    ? ''
    : `Ritmul tău: ${n1(ch.pace)} kg pe săptămână. Ținta cere ${n1(ch.need)} kg pe săptămână până pe ${esc(dateRo(ch.deadline!))}, când se oprește deficitul (cu ${3} săptămâni înaintea selecției). La ritmul de acum ajungi atunci în jur de ${kgs(ch.at!)} kg.`;
  return `<section class="road" aria-label="Drumul până la țintă">
    <div class="hero-stage road-stage"><img class="hero-wolf" src="${import.meta.env.BASE_URL}splash/umbra.webp" alt="" width="680" height="801" decoding="async"><canvas class="hero-cv" data-kind="journey" data-j="${j}" aria-hidden="true"></canvas>${pct}</div>
    <div class="road-segs" role="img" aria-label="${segs.filter((x) => x.done >= 1).length} din ${segs.length} segmente gata">${segs.map((x, i) => `<i class="${x.done >= 1 ? 'done' : i === cur ? 'cur' : ''}" style="--f:${x.done.toFixed(3)}"><u></u></i>`).join('')}</div>
    <p class="road-t">${segLine}</p>
    ${why ? `<p class="road-n">${why}</p>` : ''}
  </section>`;
}

function hero(d: string, t: DayTarget) {
  const s = ctx.get();
  const demand = demandOn(d);
  const tm = timingFor(d);
  const real = sessionsOn(d, training());
  const names = real.map((x) => x.name);
  const prefuel = s.fuel.cycling && fuelWeek(mondayOf(d)).days.find((x) => x.date === d)?.prefuel;
  const cls = demand ?? 'rest';
  return `<button class="hero ${cls}" data-f="dayopen" data-v="${d}">
    <span class="hero-k"><span class="klass">${demand ? CARB_LABEL[demand] : esc(t.label)}</span>${demand ? lvl(demand) : ''}</span>
    <span class="hero-w">${tm.hasSession ? `${esc(names.join(', '))}. ${tm.minutes} min, de la ${tm.start}.` : 'Fără antrenament.'}${prefuel ? ' Mâine e zi HIGH, așa că azi ai ceva mai mulți carbohidrați decât într-o zi ușoară obișnuită.' : ''}</span>
  </button>${fastChip(d)}`;
}

interface Slot { key: string; i: number; time: string; title: string; tag: string; goal: ReturnType<typeof mealGoal> | null; meal: Meal | null; mi: number }

/** The day's meals: the planned ones when a plan exists, otherwise the empty slots with their targets. */
function slotsOf(d: string, t: DayTarget): Slot[] {
  const s = ctx.get();
  const sl = mealSlots(d);
  const n = sl.times.length;
  const plan = s.fuel.plan[d] ?? [];
  const goal = (i: number) => (i < n ? mealGoal(t, n, i, sl.shares, sl.fatShares) : null);
  const rows: Slot[] = plan.length
    ? plan.map((m, mi) => ({ key: m.id, i: Math.min(mi, MEALS.length - 1), time: m.time || sl.times[mi] || '', title: m.name, tag: m.tag, goal: m.snack ? null : goal(mi), meal: m, mi }))
    : sl.times.map((time, i) => ({ key: `s${i}`, i, time, title: MEALS[i]!, tag: sl.tags[i] ?? '', goal: goal(i), meal: null, mi: -1 }));
  // Food logged in a slot the day no longer shows must not disappear.
  dayMeals(s, d).forEach((list, i) => { if (list.length && !rows.some((r) => r.i === i)) rows.push({ key: `s${i}`, i, time: sl.times[i] ?? rows.at(-1)?.time ?? '', title: MEALS[i]!, tag: '', goal: null, meal: null, mi: -1 }); });
  const base = sl.times[0] ? dayBase(sl.times[0]) : 0;
  rows.sort((a, b) => onClock(a.time, base) - onClock(b.time, base));
  // 2026-11-28, the user: a generated day still reads Masa 1, Masa 2, Masa 3, Masa 4, in the order of the clock; the
  // dish goes under it, with its tag
  let k = 0;
  for (const r of rows) {
    if (!r.meal) continue;
    const dish = r.meal.name;
    r.title = r.meal.snack ? 'Gustare' : `Masa ${++k}`;
    r.tag = [dish, r.meal.work ? 'la muncă' : '', r.meal.tag].filter(Boolean).join(' · ');
  }
  return rows;
}

const grams = (m: Meal) => m.items.map((it) => `${nb(n0(it.g), 'g')} ${esc(pantry.map.get(it.foodId)?.name ?? '')}`).join(', ');

/** The card's header: what it shows, and ‹ › to step to the meal before or after it. */
function cardHead(title: string, i: number | null, count: number, away: boolean) {
  const at = i ?? count;
  return `<div class="nc-h"><h2>${title}</h2>${away ? '<button class="lnk" data-az="mnow">Înapoi la ce urmează</button>' : ''}
    <button class="ib" data-az="mprev" aria-label="Masa anterioară" ${at > 0 ? '' : 'disabled'}>‹</button><button class="ib" data-az="mnext" aria-label="Masa următoare" ${i != null && i < count - 1 ? '' : 'disabled'}>›</button></div>`;
}

/** The meal card: the next meal, or the one the user stepped to. An eaten planned meal can be taken back out. */
function nextCard(d: string, slots: Slot[], shown: number | null, next: number | null) {
  const s = ctx.get();
  const slot = shown == null ? null : slots[shown] ?? null;
  if (!slot) {
    const tomorrow = addDays(d, 1);
    const f = dayFuel(tomorrow);
    const dem = demandOn(tomorrow);
    return `<section class="nextc">${cardHead('Ziua e completă', null, slots.length, false)}<p>Mâine: ${dem ? `${CARB_LABEL[dem]}, ` : ''}${nb(n0(f.kcal), 'kcal')}, ${nb(f.c, 'g')} carbohidrați.</p><button class="ghost wide" data-day="1">Vezi ziua de mâine</button></section>`;
  }
  const m = slot.meal;
  const g = slot.goal;
  const logged = dayMeals(s, d)[slot.i]!.length > 0 || !!m?.done;
  const title = shown === next ? 'Urmează' : logged ? 'Mâncat' : next == null || shown! < next ? 'Mai devreme' : 'Mai târziu';
  const acts = m && !m.done
    ? `<button class="primary" data-az="eat" data-m="${slot.mi}">Am mâncat</button><button class="ghost" data-add="${slot.i}">Altceva</button>`
    : m?.done
      ? `<button class="ghost" data-az="uneat" data-m="${slot.mi}">Scoate din jurnal</button><button class="ghost" data-add="${slot.i}">Adaugă încă ceva</button>`
      : `<button class="primary" data-add="${slot.i}">${logged ? 'Adaugă încă ceva' : 'Adaugă mâncare'}</button>${(s.fuel.plan[d] ?? []).length ? '' : '<button class="ghost" data-az="gen">Generează mesele</button>'}`;
  const dir = slide; slide = '';
  return `<section class="nextc${logged ? ' ate' : ''}${dir ? ` slide-${dir}` : ''}">${cardHead(title, shown, slots.length, shown !== next && next != null)}
    <div class="next-m">${m ? foodArt(m.name, m.items.map((it) => pantry.map.get(it.foodId)?.name ?? ''), 'md') : ''}<b class="t">${esc(slot.time)}</b><div><b>${esc(slot.title)}</b>${slot.tag ? `<small>${esc(slot.tag)}</small>` : ''}</div></div>
    ${g ? `<p class="next-g">${nb(g.c, 'g')} carbo, ${nb(g.p, 'g')} proteine, ${nb(g.f, 'g')} grăsimi</p>` : ''}
    ${m && pantry.foods.length ? `<p class="hint">${grams(m)}</p>${m.done ? '' : `<button class="lnk prep-lnk" data-az="prep" data-m="${slot.mi}">Cum o prepari ›</button>`}` : ''}
    <div class="btns">${acts}</div></section>`;
}

/** Calories of the finished days of this week against what the plan gave them. Today is never counted half done. */
/** The food review's tip for the day: the nitrate dose before a hard session, otherwise the day's rule. */
function foodTip(d: string) {
  const tip = nitrateTip(demandOn(d), trainingTime(d)) ?? ruleOfDay(d);
  return `<section class="card"><h2>${esc(tip.title)}</h2><p class="hint">${esc(tip.body)}</p></section>`;
}

function weekBank() {
  const s = ctx.get();
  const today = ctx.today();
  const start = mondayOf(today);
  let planned = 0, eaten = 0, logged = 0;
  for (let d = start; d < today; d = addDays(d, 1)) {
    const k = totals(dayMeals(s, d)).kcal;
    if (k > 0) { planned += dayFuel(d).kcal; eaten += k; logged++; }
  }
  return { planned, eaten, logged };
}

/** Three things done in one tap, right under the numbers: a glass of water, the weighing, food. */
function quick(d: string, addTo: number) {
  const s = ctx.get();
  if (d !== ctx.today()) return '';
  const lastKg = latestKg();
  const weighed = s.weights[d] != null;
  return `<div class="quick">
    <button class="qk ${weighed ? 'done' : ''}" data-az="weigh"><span class="qk-ic" data-k="scale">${icon(weighed ? 'check' : 'scale')}</span><b>${n1(weighed ? s.weights[d]! : lastKg)}<small> kg</small></b><small>${weighed ? 'Cântărit azi' : 'Cântărește-te'}</small></button>
    <button class="qk" data-add="${addTo}"><span class="qk-ic" data-k="plus">${icon('plus')}</span><b>Adaugă</b><small>mâncare</small></button>
  </div>`;
}

function weekRow(d: string) {
  if (d !== ctx.today()) return '';
  const bank = weekBank();
  return bank.logged ? `<div class="list"><div class="row"><span><b>Media săptămânii</b><small>${bank.logged} ${bank.logged === 1 ? 'zi încheiată' : 'zile încheiate'}</small></span><em>${nb(n0(bank.eaten / bank.logged), 'kcal')}<small>din ${n0(bank.planned / bank.logged)}</small></em></div></div>` : '';
}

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
  const perfect = d === today && isPerfect(sum, t);
  const streak = perfect ? perfectStreak() : 0;
  const fz: FalcoSlot[] = slots.map((x) => ({ key: x.key, i: x.i, time: x.time, title: x.title, tag: x.tag, goal: x.goal, mealDone: !!x.meal?.done, mi: x.mi, planned: x.meal ? x.meal.items.map((it) => pantry.map.get(it.foodId)?.name ?? '').filter(Boolean) : [] }));
  // 2026-12-14, the green board, one to one ("interfața vreau să fie 1 la 1 cu poza"): greeting and avatar, the
  // summary card, the shortcuts, the macro donut beside the water, the day's meals; the day's other tools follow
  return `<div class="azi nk${ctx.fresh ? ' enter' : ''}">
  ${nkHead(d)}
  ${d === today ? '' : '<button class="backbtn" data-az="today">‹ Înapoi la azi</button>'}
  ${perfect ? `<p class="perfd nk-perf"><b>Macro perfect</b>${streak > 1 ? `<span>${streak} zile la rând</span>` : ''}</p>` : ''}
  ${nkSummary(t, sum)}
  ${nkActions(d, addTo)}
  ${nkDuo(d, t, sum)}
  ${nkMeals(d, fz, addTo)}
  ${yesterday && d >= today && !journal.flat().length ? '<button class="ghost wide" data-az="copy">Copiază mesele de ieri</button>' : ''}
  ${note ? `<p class="updated">${esc(note)}</p>` : ''}
  ${pmSect('Detaliile zilei')}
  ${hero(d, t)}
  ${d === today ? readinessLine(today) : ''}
  ${foodTip(d)}
  ${quick(d, addTo)}
  ${s.fuel.intra && timingFor(d).hasSession ? `<div class="fz-intra">${dextrinHtml(timingFor(d), d, true)}</div>` : ''}
  ${d === today ? glp1Card(d) : ''}
  ${d === today ? chalTodayCard() : ''}
  ${d === ctx.today() ? weeklyCard() : ''}
  ${weekRow(d)}
  ${d === today ? trophyShelf() : ''}
  ${d === today ? road() : ''}
  </div>`;
}

/** A food's page (the board's third screen), as a sheet. */
function openFood(i: number, id: string) {
  const day = currentDate();
  const e = dayMeals(ctx.get(), day)[i]?.find((x) => x.id === id);
  if (!e) { ctx.close(); return; }
  ctx.open(nkFoodPage(day, dayFuel(day), i, e), e.name);
}

/** "Ce să mănânc acum?" (the board's "What should I eat next?"): the meal card in a sheet, with ‹ › to step through
 *  the day, what is left of it and one advice. */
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
  ctx.open(`<h2>Ce să mănânc acum?</h2>
    <p class="hint">${left >= 0 ? `Mai ai ${nb(n0(left), 'kcal')}, ${nb(n0(Math.max(0, t.p - sum.p)), 'g')} proteine și ${nb(n0(Math.max(0, t.c - sum.c)), 'g')} carbohidrați azi.` : `Ești cu ${nb(n0(-left), 'kcal')} peste ținta zilei.`}</p>
    <div class="nk-sug">${nextCard(d, slots, shown, next)}</div>
    <p class="nk-adv">${esc(nkAdvice(d, t, sum))}</p>`, 'Ce să mănânc acum?');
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

export function todayAction(el: HTMLElement): boolean {
  const s = ctx.get();
  const d = el.dataset;
  if (fzAction(el)) return true;
  if (d['nk'] === 'log') { document.getElementById('nk-log')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); return true; }
  if (d['fz'] === 'days') { fzDaysSheet(currentDate()); return true; }
  if (d['fzday']) { date = d['fzday']; pick = null; ctx.close(); ctx.fresh = true; ctx.render(); return true; }
  if (d['day']) { date = addDays(currentDate(), Number(d['day'])); ctx.fresh = true; ctx.render(); return true; }
  if (d['add'] != null) { openAdd(currentDate(), Number(d['add'])); return true; }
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
    s.days[day] = dayMeals(s, day).map((m, k) => (k === slot ? m.map((x) => (x.id === id ? nkStep(x, Number(dir)) : x)) : m));
    ctx.commit(); ctx.render();
    if (document.querySelector('#sheet .nk-page')) openFood(slot, id ?? '');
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
    ctx.commit(); ctx.render();
    ctx.toast('Aliment șters.', () => { if (before) s.days[day] = before; if (meal) meal.done = true; ctx.commit(); ctx.render(); });
    return true;
  }
  const a = d['az'];
  if (!a) return false;
  if (a === 'today') { date = ctx.today(); pick = null; ctx.fresh = true; ctx.render(); }
  if (a === 'next') { pick = null; openNext(); return true; }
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
    const before = s.days[day];
    s.days[day] = dayMeals(s, day).map((m, i) => [...m, ...prev[i]!.map((e) => { const { from: _from, ...rest } = e; return { ...rest, id: crypto.randomUUID() }; })]);
    ctx.commit(); ctx.render();
    ctx.toast('Mesele de ieri au fost copiate.', () => { if (before) s.days[day] = before; else delete s.days[day]; ctx.commit(); ctx.render(); });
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

export function todayBind() {
  document.querySelectorAll<HTMLDetailsElement>('details[data-row]').forEach((x) => x.addEventListener('toggle', () => { const k = x.dataset['row']!; if (x.open) openRows.add(k); else openRows.delete(k); }));
}
