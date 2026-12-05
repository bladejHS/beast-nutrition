/* Azi: what kind of day this is, what is left, what comes next. Read in a hurry, often in a gym. */
import { dayBase, onClock } from '../logic/shift.ts';
import { pmSect } from './premium.ts';
import { foodArt } from './foodart.ts';
import { ctx, dayLong, esc, n0, n1, nb, nowMinutes, nowTime } from '../app.ts';
import { compGuide, compPhase } from '../logic/comp.ts';
import type { DayTarget } from '../logic/calc.ts';
import type { Meal } from '../logic/mealplan.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { dayMeals, entryFrom, MEALS, totals, type Entry } from '../logic/store.ts';
import { DEXTRIN } from '../logic/foods.ts';
import { dextrinHtml } from './carbmore.ts';
import { mealGoal } from '../logic/timing.ts';
import { dayRows, nextMeal } from '../logic/today.ts';
import { CARB_LABEL, type Demand } from '../logic/training.ts';
import { waterTarget } from '../logic/wellness.ts';
import { fastChip } from './fast.ts';
import { eatPlanned, generateToday, prepHtml, uneatPlanned, waterOn } from './fuel.ts';
import { openAdd } from './log.ts';
import { DAY_KIND, heroBand, icon, lvl } from './parts.ts';
import { dayFuel, fuelWeek, latestKg, loadPantry, mealSlots, notice, pantry, sessionsOn, timingFor, training } from './state.ts';
import { openWeigh } from './body.ts';
import { glp1Card } from './glp1.ts';
import { chance, dateRo, segments } from '../logic/goal.ts';
import { trendAlpha, weightTrend } from '../logic/trend.ts';
import { isPerfect, perfectCheck, perfectStreak, trophyShelf } from './show.ts';
import { streakButton } from './streak.ts';
import { chalTodayCard } from './challenge.ts';
import { openEntryEdit } from './entryedit.ts';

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

const dayTitle = (d: string) => {
  const today = ctx.today();
  const prefix = d === today ? 'Azi, ' : d === addDays(today, 1) ? 'Mâine, ' : d === addDays(today, -1) ? 'Ieri, ' : '';
  return `${prefix}${esc(dayLong(d))}`;
};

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

/** The day's fuel: the calories as eaten / target with one bar split by macro, then a row per macro (2026-11-28). */
function numbers(d: string, t: DayTarget, sum: ReturnType<typeof totals>) {
  const left = t.kcal - sum.kcal;
  const fill = Math.min(1, sum.kcal / (t.kcal || 1));
  const state = left < -50 ? 'over' : Math.abs(left) <= t.kcal * 0.05 && sum.kcal > 0 ? 'hit' : '';
  const perfect = d === ctx.today() && isPerfect(sum, t);
  const streak = perfect ? perfectStreak() : 0;
  // 2026-11-28, the user chose "bară unică + listă": the calories in one line with one long bar split by where
  // they came from (protein, carbs, fat), then a short row per macro with what is left of it
  const pk = sum.p * 4, ck = sum.c * 4, fk = sum.f * 9, all = pk + ck + fk || 1;
  const row = (key: string, label: string, val: number, target: number) => {
    const rest = target - val;
    const say = rest > 0.5 ? `mai ai <b>${n0(rest)}</b> g` : rest < -Math.max(5, target * 0.05) ? `peste cu <b>${n0(-rest)}</b> g` : '<b>gata</b>';
    return `<div class="dq-r ${key}"><i aria-hidden="true"></i><span>${label}</span><b><span data-count="az-${key}" data-to="${Math.round(val)}">${n0(val)}</span><small> / ${n0(target)} g</small></b><em>${say}</em></div>`;
  };
  return `<section class="dash dq ${state}${perfect ? ' perfect' : ''}">
    ${perfect ? `<p class="perfd"><b>Macro perfect</b>${streak > 1 ? `<span>${streak} zile la rând</span>` : ''}</p>` : ''}
    <div class="dq-top"><p class="dq-k"><b data-count="az-eat" data-to="${Math.round(sum.kcal)}">${n0(sum.kcal)}</b><small> / ${n0(t.kcal)} kcal</small></p>
      <p class="dq-left"><b data-count="az-left" data-to="${Math.round(Math.abs(left))}">${n0(Math.abs(left))}</b> ${left < 0 ? 'peste' : 'rămase'}</p></div>
    <div class="dq-bar" role="img" aria-label="${n0(sum.kcal)} din ${n0(t.kcal)} kcal: ${n0(pk)} din proteine, ${n0(ck)} din carbohidrați, ${n0(fk)} din grăsimi">
      <div class="dq-fill" data-bar="az-k" data-to="${fill.toFixed(3)}"><i class="p" style="flex-grow:${(pk / all).toFixed(3)}"></i><i class="c" style="flex-grow:${(ck / all).toFixed(3)}"></i><i class="f" style="flex-grow:${(fk / all).toFixed(3)}"></i></div></div>
    <p class="dq-leg"><span class="p">P</span><span class="c">C</span><span class="f">G</span> din ce vin caloriile mâncate</p>
    <div class="dq-rows">${row('p', 'Proteine', sum.p, t.p)}${row('c', 'Carbo', sum.c, t.c)}${row('f', 'Grăsimi', sum.f, t.f)}</div>
    <p class="fib">Fibre <b>${n0(sum.fiber)}</b> din ${nb(`${t.fiberMin}–${t.fiberMax}`, 'g')}</p>
    ${left < -50 ? '<p class="coach">Nu e un eșec și nu trebuie compensat cu foame. Contează media săptămânii, continui normal de la masa următoare.</p>' : ''}
  </section>`;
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

function entryRow(e: Entry, i: number) {
  // an entry brought from MyFitnessPal has no weight, only the meal's totals
  // 2026-11-28: a tap on the food opens it for editing (screens/entryedit.ts)
  return `<div class="entry"><button class="ent-b" data-ent="${i}:${e.id}" aria-label="Modifică ${esc(e.name)}"><b>${esc(e.name)}</b><small>${e.g ? (e.pg ? `${(e.g / e.pg).toLocaleString('ro-RO', { maximumFractionDigits: 2 })} ${Math.abs(e.g / e.pg - 1) < 0.01 ? 'porție' : 'porții'} (${nb(n0(e.g), 'g')}), ` : `${nb(n0(e.g), 'g')}, `) : ''}${nb(n0(e.kcal), 'kcal')}, ${nb(n0(e.p), 'g')} proteine</small><i class="ent-ed" aria-hidden="true">Modifică</i></button><button class="xs" data-del="${i}:${e.id}" aria-label="Șterge ${esc(e.name)}">×</button></div>`;
}

function mealRow(x: Slot, list: Entry[], isNext: boolean) {
  const sum = totals([list]);
  const sub = x.tag ? `<small>${esc(x.tag)}</small>` : '';
  if (!list.length) {
    return `<li class="r ${isNext ? 'next' : ''}"><button class="r-b" data-add="${x.i}"><span class="sr">Adaugă la</span><span class="t">${esc(x.time)}</span><span class="b"><b>${esc(x.title)}</b>${sub}</span><span class="k">${x.goal ? `${n0(x.goal.kcal)}<small>kcal</small>` : ''}</span><i class="plus" aria-hidden="true"></i></button></li>`;
  }
  return `<li class="r done"><details data-row="${x.key}" ${openRows.has(x.key) ? 'open' : ''}><summary class="r-b"><span class="t">${esc(x.time)}</span><span class="b"><b>${esc(x.title)}</b>${sub}</span><span class="k">${n0(sum.kcal)}<small>kcal</small></span><span class="ok" aria-label="Mâncat">${icon('check')}</span><i class="chev" aria-hidden="true"></i></summary>
    ${list.map((e) => entryRow(e, x.i)).join('')}<button class="ghost wide" data-add="${x.i}">Adaugă la ${esc(x.title)}</button>${x.meal?.done ? `<button class="ghost wide" data-az="uneat" data-m="${x.mi}">Scoate ${esc(x.title)} din jurnal</button>` : ''}</details></li>`;
}

function dayList(d: string, slots: Slot[], next: Slot | null) {
  const s = ctx.get();
  const journal = dayMeals(s, d);
  const tm = timingFor(d);
  const rows = dayRows(slots.map((x) => x.time), tm.hasSession ? { start: tm.start, end: tm.end } : null, d === ctx.today() ? nowTime() : null);
  return `<ol class="daylist">${rows.map((r, k) => {
    if (r.kind === 'now') return `<li class="r nowm"><span>acum, ${esc(r.time)}</span></li>`;
    if (r.kind === 'train') return `<li class="r tr"><button class="r-b" data-f="dayopen" data-v="${d}"><span class="t">${esc(r.time)}</span><span class="b"><b>Antrenament</b><small>până la ${esc(r.end)}, ${tm.minutes} min</small></span><i class="chev" aria-hidden="true"></i></button>${s.fuel.intra ? dextrinHtml(tm, d, true) : ''}</li>`;
    const x = slots[r.i]!;
    return mealRow(x, journal[x.i] ?? [], x === next).replace('<li class="r ', `<li style="--i:${k}" class="r `);
  }).join('')}</ol>`;
}

/** Calories of the finished days of this week against what the plan gave them. Today is never counted half done. */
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
  const water = waterOn(d), wt = waterTarget(lastKg, s.waterMlKg, s.profile!.bf);
  const weighed = s.weights[d] != null;
  return `<div class="quick">
    <button class="qk" data-f="drink" data-v="250"><span class="qk-ic" data-k="water">${icon('water')}</span><b><span data-count="az-water" data-fmt="1" data-to="${(water / 1000).toFixed(1)}">${n1(water / 1000)}</span><small>/${n1(wt / 1000)} L</small></b><small>+250 ml</small><i class="fbar"><u data-bar="az-w" data-to="${Math.min(1, water / wt).toFixed(3)}"></u></i></button>
    <button class="qk ${weighed ? 'done' : ''}" data-az="weigh"><span class="qk-ic" data-k="scale">${icon(weighed ? 'check' : 'scale')}</span><b>${n1(weighed ? s.weights[d]! : lastKg)}<small> kg</small></b><small>${weighed ? 'Cântărit azi' : 'Cântărește-te'}</small></button>
    <button class="qk" data-add="${addTo}"><span class="qk-ic" data-k="plus">${icon('plus')}</span><b>Adaugă</b><small>mâncare</small></button>
  </div>`;
}

function weekRow(d: string) {
  if (d !== ctx.today()) return '';
  const bank = weekBank();
  return bank.logged ? `<div class="list"><div class="row"><span><b>Media săptămânii</b><small>${bank.logged} ${bank.logged === 1 ? 'zi încheiată' : 'zile încheiate'}</small></span><em>${nb(n0(bank.eaten / bank.logged), 'kcal')}<small>din ${n0(bank.planned / bank.logged)}</small></em></div></div>` : '';
}

/** The competition on Azi: from 3 weeks before to day 2, the step of the nutrition plan that applies now. */
function compTodayCard(d: string): string {
  const s = ctx.get(); const comp = s.fuel.comp; const cp = compPhase(comp, d);
  if (!comp || !cp || cp.daysTo > 21) return '';
  const g = compGuide(comp, d, latestKg(), s.profile!.bf, !!s.glp1?.on);
  const pick = cp.phase === 'day1' ? g.filter((x) => /Ziua 1|Hidratarea|Cafeină|Între probe|Refacerea/.test(x.title)) : cp.phase === 'day2' ? g.filter((x) => /Ziua 2|Hidratarea|Cafeină/.test(x.title)) : cp.daysTo === 1 ? g.filter((x) => /Ziua dinainte|Bolnav/.test(x.title)) : cp.phase === 'taper' ? g.filter((x) => /Fără deficit|Suc de sfeclă/.test(x.title)) : g.filter((x) => /Deficitul scade|Repetă mâncarea/.test(x.title));
  const head = cp.phase === 'day1' ? 'Azi e ziua 1 a concursului' : cp.phase === 'day2' ? 'Azi e ziua 2 a concursului' : `Concurs în ${cp.daysTo} ${cp.daysTo === 1 ? 'zi' : 'zile'}`;
  return `<section class="card"><h2>${head}</h2>${pick.map((x) => `<div class="bk"><b>${esc(x.title)}</b><p>${esc(x.text)}</p><small class="hint">${esc(x.when)} · ${esc(x.src)}</small></div>`).join('')}<p class="hint">Planul complet: Carb cycling → Antrenamentul: APEX → Concursul.</p></section>`;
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
  if (pick && (pick.date !== d || pick.i >= slots.length)) pick = null;
  const shown = pick ? pick.i : idx != null && idx >= 0 ? idx : null;
  if (s.fuel.plan[d]?.length && !pantry.foods.length) void loadPantry().then(() => ctx.render()).catch(() => { /* the meals still show, without their foods */ });
  const yesterday = dayMeals(s, addDays(d, -1)).flat().length > 0;
  const note = notice.text;
  notice.text = '';
  const addTo = next?.i ?? slots.find((x) => !journal[x.i]!.length)?.i ?? 0;
  perfectCheck(d, sum, t);
  // the entrance plays once per visit (ctx.fresh), never when an action redraws the screen
  return `<div class="azi${ctx.fresh ? ' enter' : ''}">
  <header class="dhead"><span class="wolf" aria-hidden="true"></span><h1>${dayTitle(d)}</h1><button class="ib" data-day="-1" aria-label="Ziua anterioară">‹</button><button class="ib" data-day="1" aria-label="Ziua următoare">›</button>${streakButton()}</header>
  ${d === today ? road() : heroBand(DAY_KIND[(new Date(`${d}T12:00:00`).getDay() + 6) % 7]!)}
  ${d === today ? trophyShelf() : ''}
  ${d === today ? '' : '<button class="backbtn" data-az="today">‹ Înapoi la azi</button>'}
  ${hero(d, t)}
  ${d === today ? glp1Card(d) : ''}
  ${compTodayCard(d)}
  ${d === today ? chalTodayCard() : ''}
  ${note ? `<p class="updated">${esc(note)}</p>` : ''}
  ${numbers(d, t, sum)}
  ${quick(d, addTo)}
  ${d === today ? nextCard(d, slots, shown, idx != null && idx >= 0 ? idx : null) : ''}
  ${pmSect('Ziua')}
  ${dayList(d, slots, next)}
  ${weekRow(d)}
  ${yesterday && d >= today && !journal.flat().length ? '<button class="ghost wide" data-az="copy">Copiază mesele de ieri</button>' : ''}
  </div>
  <button class="fab" data-add="${addTo}" aria-label="Adaugă mâncare">${icon('plus')}</button>`;
}

export function todayAction(el: HTMLElement): boolean {
  const s = ctx.get();
  const d = el.dataset;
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
  if (a === 'mprev' || a === 'mnext' || a === 'mnow') { stepMeal(a); return true; }
  if (a === 'eat') { pick = null; void eatPlanned(currentDate(), Number(d['m'])); }
  if (a === 'uneat') uneatPlanned(currentDate(), Number(d['m']));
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
  const d = currentDate();
  const t = dayFuel(d);
  const slots = slotsOf(d, t);
  const journal = dayMeals(ctx.get(), d);
  const logged = slots.map((x) => journal[x.i]!.length > 0 || !!x.meal?.done);
  const n = nextMeal(logged, slots.map((x) => x.time), nowMinutes());
  const at = pick?.date === d ? pick.i : n ?? slots.length;
  const to = a === 'mnow' ? n ?? slots.length : Math.max(0, Math.min(slots.length - 1, at + (a === 'mprev' ? -1 : 1)));
  slide = to > at ? 'r' : to < at ? 'l' : '';
  pick = a === 'mnow' || to === n ? null : { date: d, i: to };
  ctx.render();
}

export function todayBind() {
  document.querySelectorAll<HTMLDetailsElement>('details[data-row]').forEach((x) => x.addEventListener('toggle', () => { const k = x.dataset['row']!; if (x.open) openRows.add(k); else openRows.delete(k); }));
}
