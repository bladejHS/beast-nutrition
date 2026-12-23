/* "Mesele de azi", written like a menu: every meal with its plate, its hour and its calories, every food a line with
   dots up to its number. A tap on a food opens its page, where the amount changes and the macros and micronutrients
   follow. Beside them the water, in glasses. Every number comes from the journal and the plan. */
import { ctx, dayLong, dayShort, esc, n0, n1, nb } from '../app.ts';
import type { DayTarget } from '../logic/calc.ts';
import { addDays } from '../logic/review.ts';
import { dayMeals, MEALS, totals, type Entry } from '../logic/store.ts';
import { MICROS, waterTarget } from '../logic/wellness.ts';
import type { DaySlot } from './days.ts';
import { rescale } from './entryedit.ts';
import { foodArt } from './foodart.ts';
import { waterOn } from './fuel.ts';
import { ic } from './icons.ts';
import { cup, dish, macroBar, pcg, sect } from './parts.ts';
import { latestKg } from './state.ts';

type Sum = ReturnType<typeof totals>;

const amountText = (e: Entry) => (e.g > 0 ? (e.pg && e.pg > 0 ? `${String(Math.round((e.g / e.pg) * 10) / 10).replace('.', ',')} × ${nb(n0(e.pg), 'g')}` : nb(n0(e.g), 'g')) : 'o porție');

/** The day's meals: yesterday, today, tomorrow; a course for each meal, a line for each food. */
export function mealsMenu(d: string, slots: DaySlot[]): string {
  const journal = dayMeals(ctx.get(), d);
  const today = ctx.today();
  const near = [addDays(today, -1), today, addDays(today, 1)];
  const seg = (day: string, label: string) => `<button class="${day === d ? 'on' : ''}" aria-pressed="${day === d}" data-fzday="${day}">${label}</button>`;
  const top = (art: string, x: DaySlot, right: string, more = '') => `<header>${art}<div><h3>${esc(x.title)}</h3><small>${[esc(x.time), more].filter(Boolean).join(', ')}</small></div>${right}</header>`;
  const course = (x: DaySlot) => {
    const list = journal[x.i] ?? [];
    const where = x.title.toLowerCase();
    if (list.length) {
      const sum = totals([list]);
      return `<article class="meal" data-key="m:${x.key}">${top(foodArt(x.tag, list.map((e) => e.name)), x, `<b class="kc">${n0(sum.kcal)}<small> kcal</small></b>`)}
        <ul>${list.map((e) => `<li data-key="e:${e.id}">${dish(esc(e.name), amountText(e), n0(e.kcal), `data-nkd="${x.i}:${e.id}"`)}</li>`).join('')}</ul>
        <footer>${pcg(sum)}<button class="lnk" data-add="${x.i}" aria-label="Adaugă la ${esc(where)}">${ic('plus')}Adaugă</button></footer></article>`;
    }
    if (x.planned.length && x.goal) {
      return `<article class="meal plan" data-key="m:${x.key}">${top(foodArt(x.tag, x.planned), x, `<b class="kc">${n0(x.goal.kcal)}<small> kcal</small></b>`, x.less ? 'din plan, porție mai mică' : 'din plan')}
        <button class="course" data-az="prep" data-m="${x.mi}"><b>${esc(x.tag || x.title)}</b><small>${esc(x.planned.join(', '))}</small></button>
        <footer>${x.mi >= 0 && !x.mealDone ? `<button class="primary" data-az="eat" data-m="${x.mi}">Am mâncat</button>` : ''}<button class="ghost" data-add="${x.i}">Altceva</button></footer></article>`;
    }
    return `<article class="meal none" data-key="m:${x.key}">${top('<i class="noplate" aria-hidden="true"></i>', x, `<button class="ghost" data-add="${x.i}" aria-label="Adaugă la ${esc(where)}">Adaugă</button>`, x.goal ? `cam ${nb(n0(x.goal.kcal), 'kcal')}` : '')}</article>`;
  };
  return `${sect(d === today ? 'Mesele de azi' : `Mesele de ${esc(near.includes(d) ? (d < today ? 'ieri' : 'mâine') : dayLong(d).split(',')[0] ?? '')}`)}
    <div class="seg">${seg(near[0] ?? '', 'Ieri')}${seg(today, 'Azi')}${seg(near[2] ?? '', 'Mâine')}${near.includes(d) ? '' : `<button class="on" data-fz="days">${esc(dayShort(d))} ${Number(d.slice(8))}</button>`}</div>
    <section class="menu" id="nk-log">${slots.map(course).join('')}</section>`;
}

/** The day's water in eight glasses: together they are the target. */
export function waterGlasses(w: number, target: number): string {
  const GLASSES = 8, full = Math.min(GLASSES, (w / (target || 1)) * GLASSES);
  return `<div class="cups" role="img" aria-label="${n0(w)} din ${n0(target)} ml">${Array.from({ length: GLASSES }, (_, i) => cup(`w${i}`, full - i, 'w')).join('')}</div>`;
}

/** The water of the day, and one tap for the next glass. */
export function waterCard(d: string): string {
  const w = waterOn(d), target = waterTarget(latestKg(), ctx.get().waterMlKg);
  return `<section class="water">${sect('Apă')}
    <div class="wt"><p class="big"><b data-count="nk-w" data-fmt="1" data-to="${(w / 1000).toFixed(1)}">${n1(w / 1000)}</b>din ${n1(target / 1000)} l</p>${d === ctx.today() ? '<button class="ghost" data-f="drink" data-v="250">+250 ml</button>' : ''}</div>
    ${waterGlasses(w, target)}
  </section>`;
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
  if (d === ctx.today() && w < wt * 0.6) return `Ai băut ${n1(w / 1000)} l din ${n1(wt / 1000)} l. Un pahar de apă acum te ajută și la foame.`;
  return 'Ziua arată bine. Păstrează ritmul la mesele rămase.';
}
