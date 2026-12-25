/* "Mesele de azi" as one thread (2026-12-24): every meal a knot at its hour, closed to one line and opened by a tap; the
   next one stands open on its plate, with what to do about it; the training hangs at its hour between them. A tap on a
   food opens its page, where the amount changes and the macros and micronutrients follow. Every number comes from the
   journal and the plan. */
import { ctx, dayLong, dayShort, esc, n0, n1, nb, nowMinutes } from '../app.ts';
import type { DayTarget } from '../logic/calc.ts';
import { addDays } from '../logic/review.ts';
import { dayBase, onClock } from '../logic/shift.ts';
import { dayMeals, MEALS, totals, type Entry } from '../logic/store.ts';
import { dayRows } from '../logic/today.ts';
import { MICROS, waterTarget } from '../logic/wellness.ts';
import type { DaySlot } from './days.ts';
import { rescale } from './entryedit.ts';
import { foodArt } from './foodart.ts';
import { waterOn } from './fuel.ts';
import { ic } from './icons.ts';
import { dish, macroBar, pcg } from './parts.ts';
import { latestKg } from './state.ts';

type Sum = ReturnType<typeof totals>;

const amountText = (e: Entry) => (e.g > 0 ? (e.pg && e.pg > 0 ? `${String(Math.round((e.g / e.pg) * 10) / 10).replace('.', ',')} × ${nb(n0(e.pg), 'g')}` : nb(n0(e.g), 'g')) : 'o porție');

/** Yesterday, today, tomorrow, and the day picked further back when it is none of them. */
function dayTabs(d: string): string {
  const today = ctx.today(), near = [addDays(today, -1), today, addDays(today, 1)];
  const seg = (day: string, label: string) => `<button class="${day === d ? 'on' : ''}" aria-pressed="${day === d}" data-fzday="${day}">${label}</button>`;
  return `<div class="seg fine">${seg(near[0] ?? '', 'Ieri')}${seg(today, 'Azi')}${seg(near[2] ?? '', 'Mâine')}${near.includes(d) ? '' : `<button class="on" data-fz="days">${esc(dayShort(d))} ${Number(d.slice(8))}</button>`}</div>`;
}

/** The foods of a planned meal the way a recipe lists them: "180 g mușchi de vită, 250 g cartofi". */
const recipe = (x: DaySlot) => x.planned.map((f) => {
  const name = f.name.replace(/, /g, ' ');
  // a brand keeps its capital, a plain food does not
  return `${nb(n0(f.g), 'g')} ${esc(/\p{Lu}/u.test(name.slice(1)) ? name : name.charAt(0).toLowerCase() + name.slice(1))}`;
}).join(', ');

/** The training of the day, as the thread shows it. */
export interface Gym { time: string; end: string; min: number; names: string[] }

/** The thread of the day. `next`: the meal that comes now, by its place in `slots`; `menu`: the day can still get one. */
export function mealsMenu(d: string, slots: DaySlot[], next: number | null, gym: Gym | null, menu: boolean): string {
  const journal = dayMeals(ctx.get(), d), today = ctx.today();
  const near = [addDays(today, -1), today, addDays(today, 1)];
  const line = (x: DaySlot, plate: string, sub: string, right: string) => `<span class="pl">${plate}</span><b>${esc(x.title)}</b>${right}<small>${sub}</small>`;
  const base = dayBase(slots[0]?.time ?? '08:00');
  /** Of the meal that comes now: its hour may have passed without it. */
  const due = (x: DaySlot) => `${onClock(x.time, base) + base < nowMinutes() - 30 ? 'Era la' : 'Urmează la'} ${esc(x.time)}`;
  const kcal = (v: number) => `<em>${n0(v)}<small> kcal</small></em>`;
  const knot = (x: DaySlot, now: boolean, k: number) => {
    const list = journal[x.i] ?? [], key = `data-key="m:${x.key}" style="--k:${k}"`, where = esc(x.title.toLowerCase());
    if (list.length) {
      const sum = totals([list]);
      return `<details class="knot eaten" data-keep="m:${x.key}" ${key}><summary>${line(x, `${foodArt(x.tag, list.map((e) => e.name))}<i class="ok">${ic('check')}</i>`, `${esc(x.time)}, ${esc(x.tag || list.map((e) => e.name).join(', '))}`, kcal(sum.kcal))}</summary>
        <div class="kn-in"><ul>${list.map((e) => `<li data-key="e:${e.id}">${dish(esc(e.name), amountText(e), n0(e.kcal), `data-nkd="${x.i}:${e.id}"`)}</li>`).join('')}</ul>
        <footer>${pcg(sum)}<button class="lnk" data-add="${x.i}" aria-label="Adaugă la ${where}">${ic('plus')}Adaugă</button></footer></div></details>`;
    }
    if (x.planned.length && x.goal) {
      const acts = `<div class="btns">${x.mi >= 0 && !x.mealDone ? `<button class="primary" data-az="eat" data-m="${x.mi}">Am mâncat</button>` : ''}<button class="ghost" data-add="${x.i}">Altceva</button></div>`;
      const inside = `<p class="kn-f">${recipe(x)}.</p><footer>${pcg(x.goal)}<button class="lnk" data-az="prep" data-m="${x.mi}">Cum o prepari</button></footer>${x.less ? '<p class="hint">Porție mai mică: azi ai mâncat peste plan.</p>' : ''}${acts}`;
      const plate = foodArt(x.tag, x.planned.map((f) => f.name));
      return now
        ? `<article class="knot next" ${key}><div class="kn-c" data-key="n:${x.key}"><header>${line(x, plate, due(x), kcal(x.goal.kcal))}</header><h3 class="course">${esc(x.tag || x.title)}</h3>${inside}</div></article>`
        : `<details class="knot plan" data-keep="m:${x.key}" ${key}><summary>${line(x, plate, `${esc(x.time)}, ${esc(x.tag)}`, kcal(x.goal.kcal))}</summary><div class="kn-in">${inside}</div></details>`;
    }
    const about = x.goal ? `cam ${nb(n0(x.goal.kcal), 'kcal')}` : '', empty = '<i class="noplate"></i>';
    return now
      ? `<article class="knot next" ${key}><div class="kn-c" data-key="n:${x.key}"><header>${line(x, empty, due(x), x.goal ? kcal(x.goal.kcal) : '')}</header>${x.goal ? `<footer>${pcg(x.goal)}</footer>` : ''}
        <div class="btns"><button class="primary" data-add="${x.i}">Adaugă mâncare</button>${menu ? '<button class="ghost" data-az="gen">Fă meniul</button>' : ''}</div></div></article>`
      : `<article class="knot none" ${key}>${line(x, empty, [esc(x.time), about].filter(Boolean).join(', '), `<button class="step" data-add="${x.i}" aria-label="Adaugă la ${where}">${ic('plus')}</button>`)}</article>`;
  };
  const rows = dayRows(slots.map((x) => x.time), gym && { start: gym.time, end: gym.end }, null).map((r, k) => {
    if (r.kind === 'train' && gym) return `<button class="knot gym" data-f="dayopen" data-v="${d}" data-key="gym" style="--k:${k}"><span class="pl">${ic('dumbbell')}</span><b>Antrenament</b><i class="chev"></i><small>${esc(gym.time)}, ${gym.min} min</small><small class="names">${esc(gym.names.join(', '))}</small></button>`;
    const slot = r.kind === 'meal' ? slots[r.i] : undefined;
    return slot && r.kind === 'meal' ? knot(slot, r.i === next, k) : '';
  }).join('');
  const name = d === today ? 'Mesele de azi' : `Mesele de ${near.includes(d) ? (d < today ? 'ieri' : 'mâine') : dayLong(d).split(',')[0] ?? ''}`;
  return `<header class="pm-sec tabs"><h2>${esc(name)}</h2>${dayTabs(d)}</header>
    <section class="thread" id="nk-log">${rows}</section>`;
}

/** The day's water as one bar, a piece for each drink, out to the target. */
export function waterBar(drinks: { id: string; ml: number }[], target: number): string {
  const all = drinks.reduce((sum, x) => sum + x.ml, 0), left = Math.max(0, target - all);
  return `<div class="sips" role="img" aria-label="${n0(all)} din ${n0(target)} ml">${drinks.map((x) => `<i style="flex-grow:${x.ml}"><u data-bar="sip-${esc(x.id)}" data-from="0" data-to="1"></u></i>`).join('')}${left ? `<i class="left" style="flex-grow:${left}"></i>` : ''}</div>`;
}

/** − amount + : half a serving when the food was added by servings, 25 g otherwise. */
const stepper = (i: number, e: Entry) => `<div class="amount pill"><button class="step" data-nst="${i}:${e.id}:-1" aria-label="Mai puțin">${ic('minus')}</button><p><b data-count="fd-${e.id}" data-to="${Math.round(e.g)}">${n0(e.g)}</b><span>${e.pg && e.pg > 0 ? `g, adică ${String(Math.round((e.g / e.pg) * 10) / 10).replace('.', ',')} × ${n0(e.pg)} g` : 'grame'}</span></p><button class="step" data-nst="${i}:${e.id}:1" aria-label="Mai mult">${ic('plus')}</button></div>`;

/** A food's page: its plate, the amount, what it brings and how much of the day that is. */
export function foodPage(day: string, t: DayTarget, i: number, e: Entry): string {
  const s = ctx.get();
  const pct = t.kcal ? Math.round((e.kcal / t.kcal) * 100) : 0;
  const bar = (k: string, label: string, g: number, tg: number) => macroBar(`fd-${e.id}`, k, label, g, tg);
  const sex = s.profile?.sex ?? 'm', age = s.profile?.age ?? 30;
  const micros = MICROS.flatMap((m) => { const v = e.m?.[m.key]; return m.limit || v == null ? [] : [{ name: m.name, p: (v / m.ref(sex, age)) * 100 }]; }).sort((a, b) => b.p - a.p).slice(0, 6);
  const when = day === ctx.today() ? 'Azi' : dayShort(day);
  return `<div class="food">
    ${foodArt(e.name, [e.name], 'big')}
    <h2>${esc(e.name)}</h2>
    <p class="hint"><span class="cap">${esc(when)}</span> la ${esc((MEALS[i] ?? 'masă').toLowerCase())}${e.g > 0 ? `, cu ${nb(Math.round((e.kcal / e.g) * 100), 'kcal')} la 100 g` : ''}</p>
    ${e.g > 0 ? stepper(i, e) : ''}
    <p class="big kcal"><b data-count="fd-${e.id}-k" data-to="${Math.round(e.kcal)}">${n0(e.kcal)}</b>kcal, ${pct}% din zi</p>
    <ul class="nut">${bar('p', 'Proteine', e.p, t.p)}${bar('c', 'Carbohidrați', e.c, t.c)}${bar('f', 'Grăsimi', e.f, t.f)}${bar('fi', 'Fibre', e.fiber, t.fiberMin)}</ul>
    <p class="hint">Barele arată partea din ținta zilei.</p>
    ${micros.length ? `<h3>Micronutrienți</h3>${micros.map((x) => dish(esc(x.name), '', `${Math.round(x.p)}%`)).join('')}<p class="hint">Din doza zilnică recomandată.</p>` : ''}
    <div class="btns"><button class="ghost" data-ent="${i}:${e.id}">Modifică</button><button class="ghost" data-del="${i}:${e.id}">Șterge</button></div>
  </div>`;
}

/** The amount after one − or + on a food. */
export function stepEntry(e: Entry, dir: number): Entry {
  if (!(e.g > 0)) return e;
  const step = e.pg && e.pg > 0 ? e.pg / 2 : 25;
  return rescale(e, Math.max(step, Math.round((e.g + dir * step) / step) * step));
}

/** One advice from the day as it stands: first food, fibre, protein, water. */
export function dayAdvice(d: string, t: DayTarget, sum: Sum): string {
  const s = ctx.get();
  if (sum.kcal === 0) return 'Notează prima masă a zilei: totalurile și recomandările pornesc de la ea.';
  if (sum.fiber < t.fiberMin * 0.6) return `Pune legume la masa următoare, cel puțin 400 g pe zi: ai ${n0(sum.fiber)} g fibre din ${n0(t.fiberMin)} g.`;
  if (t.p - sum.p > 30) return `Mai ai ${n0(t.p - sum.p)} g de proteine până la țintă. Pune o sursă slabă la masa următoare.`;
  const w = waterOn(d), wt = waterTarget(latestKg(), s.waterMlKg);
  if (d === ctx.today() && w < wt * 0.6) return `Ai băut ${n1(w / 1000)} l din ${n1(wt / 1000)} l. Încă 250 ml acum te ajută și la foame.`;
  return 'Ziua arată bine. Păstrează ritmul la mesele rămase.';
}
