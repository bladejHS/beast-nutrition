/* The Acasă board, one to one with the green board the user sent on 2026-12-14 ("interfața vreau să fie 1 la 1 cu
   poza"). Name stays NUTRIX. Three screens of the board, in the app's words:
   1. the greeting with the date and the avatar, one card with the calorie ring, three numbers beside it and the
      three macros under it, a row of square shortcuts, then the macro donut and the water side by side;
   2. "Mesele de azi": yesterday / today / tomorrow, each meal a section, each food a card with its plate, the macro
      chips, its calories and a − / + for the amount;
   3. the food's page (a tap on a food): the plate big, its calories beside a bar per nutrient, three numbers and
      its micronutrients.
   Every number comes from the journal and the plan. */
import { ctx, dayShort, esc, n0, n1 } from '../app.ts';
import type { DayTarget } from '../logic/calc.ts';
import { addDays } from '../logic/review.ts';
import { dayMeals, totals, type Entry } from '../logic/store.ts';
import { MICROS, waterTarget } from '../logic/wellness.ts';
import { latestKg } from './state.ts';
import { waterOn } from './fuel.ts';
import { logStreak } from './streak.ts';
import { userName, type FalcoSlot } from './falco.ts';
import { foodArt } from './foodart.ts';
import { rescale } from './entryedit.ts';

type Sum = ReturnType<typeof totals>;

const SV = (d: string) => `<svg class="nk-i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const NK = {
  flame: SV('<path fill="currentColor" d="M12.5 2c.6 3.6 5.5 6.3 5.5 11.4A6 6 0 0 1 6 13.6c0-2.6 1.2-4.4 2.7-5.8.3 1.6 1.1 2.6 2.2 3.1C10.9 8.1 11.2 4.8 12.5 2z"/>'),
  drop: SV('<path fill="currentColor" d="M12 2.5c2.8 4 6 7.4 6 11.2a6 6 0 0 1-12 0C6 9.9 9.2 6.5 12 2.5z"/>'),
  scale: SV('<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M8 9.5a5.5 5.5 0 0 1 8 0M12 12.5l1.6-2.6"/>'),
  search: SV('<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="m16 16 4.5 4.5"/>'),
  bulb: SV('<path fill="currentColor" d="M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.6.4.9 1 .9 1.7V17h5.8v-1c0-.7.3-1.3.9-1.7A6.5 6.5 0 0 0 12 2.5z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M9.4 19.6h5.2M10.4 22h3.2"/>'),
  chev: SV('<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M9.5 5.5 16 12l-6.5 6.5"/>'),
  down: SV('<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M6.5 9.5 12 15l5.5-5.5"/>'),
  plus: SV('<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M12 5.5v13M5.5 12h13"/>'),
  minus: SV('<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M5.5 12h13"/>'),
  check: SV('<circle cx="12" cy="12" r="10" fill="currentColor"/><path fill="none" stroke="#0b1206" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M7.2 12.3l3.1 3.1 6.5-6.6"/>'),
  plate: SV('<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3.6" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".6"/>'),
};

function greet() { const h = new Date().getHours(); return h < 5 ? 'Noapte bună' : h < 11 ? 'Bună dimineața' : h < 18 ? 'Bună ziua' : 'Bună seara'; }
const dateLine = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });

/** The date small, the greeting with the name, the avatar on the right (a tap changes the name). */
export function nkHead(d: string) {
  const name = userName();
  const initial = (name || 'N').slice(0, 1).toUpperCase();
  return `<header class="nk-head">
    <div class="nk-hi"><span>${esc(dateLine(d))}</span><h1>${greet()}, <button class="nk-name" data-fz="name">${name ? esc(name) : 'campionule'}</button></h1></div>
    <button class="nk-av" data-fz="name" aria-label="Numele tău">${esc(initial)}</button>
  </header>`;
}

/** The big card: the ring with what is left, three numbers beside it, and the three macros under it. */
export function nkSummary(t: DayTarget, sum: Sum) {
  const f = Math.min(1, sum.kcal / (t.kcal || 1));
  const left = t.kcal - sum.kcal;
  const stat = (label: string, v: string) => `<li><span>${label}</span><b>${v}</b></li>`;
  const mac = (k: string, label: string, v: number, tg: number) => `<div class="nk-m ${k}"><span><i></i>${label}</span><b><span data-count="nk-${k}" data-to="${Math.round(v)}">${n0(v)}</span><small> / ${n0(tg)} g</small></b><i class="bar"><u data-bar="nk-${k}b" data-to="${Math.min(1, v / (tg || 1)).toFixed(3)}"></u></i></div>`;
  return `<section class="nk-card nk-sum">
    <div class="nk-top">
      <div class="nk-ring${left < 0 ? ' over' : ''}" role="img" aria-label="${left >= 0 ? `${n0(left)} kcal rămase` : `${n0(-left)} kcal peste țintă`}">
        <svg viewBox="0 0 120 120"><circle class="trk" cx="60" cy="60" r="50"/><circle class="arc" data-ring="nk-k" data-to="${f.toFixed(3)}" cx="60" cy="60" r="50" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>
        <div><b data-count="nk-left" data-to="${Math.round(Math.abs(left))}">${n0(Math.abs(left))}</b><small>${left >= 0 ? 'kcal rămase' : 'kcal peste'}</small></div>
      </div>
      <ul class="nk-stats">${stat('Țintă', n0(t.kcal))}${stat('Mâncat', n0(sum.kcal))}${stat('Fibre', `${n0(sum.fiber)} g`)}</ul>
    </div>
    <div class="nk-macros">${mac('p', 'Proteine', sum.p, t.p)}${mac('c', 'Carbo', sum.c, t.c)}${mac('f', 'Grăsimi', sum.f, t.f)}</div>
  </section>`;
}

/** The row of square shortcuts under the card; it scrolls sideways, like the board's. */
export function nkActions(d: string, addTo: number) {
  const s = ctx.get();
  const today = d === ctx.today();
  const n = logStreak();
  const weighed = s.weights[d] != null;
  const tile = (k: string, ic: string, label: string, sub: string, attr: string) => `<button class="nk-act ${k}" ${attr}>${ic}<b>${label}</b><small>${sub}</small></button>`;
  return `<section class="nk-acts">
    ${tile('add', NK.search, 'Adaugă', 'mâncare', `data-add="${addTo}"`)}
    ${today ? tile('next', NK.bulb, 'Ce mănânc', 'acum', 'data-az="next"') : ''}
    ${today ? tile('kg', NK.scale, weighed ? `${n1(s.weights[d]!)} kg` : 'Cântar', weighed ? 'cântărit azi' : 'cântărește-te', 'data-az="weigh"') : ''}
    ${tile('stk', NK.flame, `${n} ${n === 1 ? 'zi' : 'zile'}`, 'la rând', 'data-stk="open"')}
  </section>`;
}

/** The donut of where the calories came from, beside the water with its glasses and a quick glass. */
export function nkDuo(d: string, t: DayTarget, sum: Sum) {
  const s = ctx.get();
  const eaten = sum.kcal > 0;
  const src = eaten ? sum : t;
  const kp = src.p * 4, kc = src.c * 4, kf = src.f * 9;
  const all = kp + kc + kf || 1;
  const parts: [string, number][] = [['p', kp / all], ['c', kc / all], ['f', kf / all]];
  let at = 0;
  const arcs = parts.map(([k, v]) => { const len = Math.max(0, v * 100 - 1.5); const el = `<circle class="${k}" cx="30" cy="30" r="24" pathLength="100" stroke-dasharray="${len.toFixed(2)} 100" stroke-dashoffset="${(-at).toFixed(2)}"/>`; at += v * 100; return el; }).join('');
  const leg = (k: string, label: string, v: number) => `<li class="${k}"><i></i>${label}<b>${Math.round(v * 100)}%</b></li>`;
  const w = waterOn(d), wt = waterTarget(latestKg(), s.waterMlKg);
  const glasses = 8;
  const full = Math.min(glasses, (w / (wt || 1)) * glasses);
  const bars = Array.from({ length: glasses }, (_, i) => `<i style="--f:${Math.max(0, Math.min(1, full - i)).toFixed(2)}"></i>`).join('');
  const donut = `<div class="nk-card nk-donut">
      <h3>Macronutrienți</h3>
      <div class="nk-dn"><svg viewBox="0 0 60 60" aria-hidden="true"><circle class="trk" cx="30" cy="30" r="24"/>${arcs}</svg>
        <ul>${leg('p', 'Proteine', parts[0]![1])}${leg('c', 'Carbo', parts[1]![1])}${leg('f', 'Grăsimi', parts[2]![1])}</ul></div>
      <button class="nk-sbtn" data-tab="mese">${eaten ? 'Din ce ai mâncat' : 'Planul zilei'}</button>
    </div>`;
  return `<section class="nk-duo${s.track === 'none' ? ' one' : ''}">
    ${s.track === 'none' ? '' : donut}
    <div class="nk-card nk-water">
      <h3>Apă</h3>
      <p><b data-count="nk-w" data-fmt="1" data-to="${(w / 1000).toFixed(1)}">${n1(w / 1000)}</b><small> / ${n1(wt / 1000)} L</small></p>
      <div class="nk-gl" role="img" aria-label="${n0(w)} din ${n0(wt)} ml">${bars}</div>
      ${d === ctx.today() ? '<button class="nk-sbtn go" data-f="drink" data-v="250">+ 250 ml</button>' : '<span class="nk-sbtn">—</span>'}
    </div>
  </section>`;
}

const chips = (x: { p: number; c: number; f: number }) => `<span class="nk-chips"><i class="p">P ${n0(x.p)}</i><i class="c">C ${n0(x.c)}</i><i class="f">G ${n0(x.f)}</i></span>`;
const amount = (e: Entry) => (e.pg && e.pg > 0 ? `${String(Math.round((e.g / e.pg) * 10) / 10).replace('.', ',')}` : `${n0(e.g)} g`);

/** − amount + : half a serving when the food was added by servings, 25 g otherwise. */
const stepper = (i: number, e: Entry) => (e.g > 0
  ? `<span class="nk-step"><button data-nst="${i}:${e.id}:-1" aria-label="Mai puțin ${esc(e.name)}">${NK.minus}</button><em>${amount(e)}</em><button data-nst="${i}:${e.id}:1" aria-label="Mai mult ${esc(e.name)}">${NK.plus}</button></span>`
  : '');

function foodCard(i: number, e: Entry) {
  return `<li class="nk-food"><button class="nk-fb" data-nkd="${i}:${e.id}">${foodArt(e.name, [e.name], 'nk-th')}<span class="nk-ft"><b>${esc(e.name)}</b><small>${e.g ? `${n0(e.g)} g` : 'porție'}</small>${chips(e)}</span></button>
    <span class="nk-fr"><b>${n0(e.kcal)}</b>${stepper(i, e)}</span></li>`;
}

/** "Mesele de azi": yesterday, today, tomorrow; a section per meal, a card per food. */
export function nkMeals(d: string, slots: FalcoSlot[], addTo: number) {
  const s = ctx.get();
  const journal = dayMeals(s, d);
  const today = ctx.today();
  const seg = (day: string, label: string) => `<button class="${day === d ? 'on' : ''}" data-fzday="${day}">${label}</button>`;
  const other = d !== today && d !== addDays(today, -1) && d !== addDays(today, 1);
  const section = (x: FalcoSlot) => {
    const list = journal[x.i] ?? [];
    const sum = totals([list]);
    const head = `<div class="nk-sh"><b>${NK.down}${esc(x.title)}<em>${esc(x.time)}</em></b><span>${list.length ? `${n0(sum.kcal)} kcal` : x.goal ? `plan ${n0(x.goal.kcal)} kcal` : ''}</span></div>`;
    if (list.length) return `<section class="nk-ms">${head}<ul>${list.map((e) => foodCard(x.i, e)).join('')}</ul></section>`;
    if (x.planned.length && x.goal) {
      return `<section class="nk-ms">${head}<ul><li class="nk-food plan"><span class="nk-fb">${foodArt(x.tag || x.title, x.planned, 'nk-th')}<span class="nk-ft"><b>${esc(x.tag.split(' · ')[0] || x.title)}</b><small>${esc(x.planned.slice(0, 3).join(', '))}</small>${chips(x.goal)}</span></span>
        <span class="nk-fr"><b>${n0(x.goal.kcal)}</b>${x.mi >= 0 && !x.mealDone ? `<button class="nk-eat" data-az="eat" data-m="${x.mi}">Am mâncat</button>` : ''}</span></li></ul></section>`;
    }
    return `<section class="nk-ms">${head}<button class="nk-empty" data-add="${x.i}"><span>${NK.plate}</span><span><b>Nimic notat încă</b><small>Adaugă ce mănânci la ${esc(x.title)}</small></span>${NK.plus}</button></section>`;
  };
  return `<section class="nk-log" id="nk-log">
    <div class="nk-lh"><h2>${d === today ? 'Mesele de azi' : `Mesele din ${esc(dayShort(d))}`}</h2><button class="nk-pill" data-add="${addTo}">${NK.plus}Adaugă</button></div>
    <div class="nk-seg">${seg(addDays(today, -1), 'Ieri')}${seg(today, 'Azi')}${seg(addDays(today, 1), 'Mâine')}${other ? `<button class="on" data-fz="days">${esc(dayShort(d))}</button>` : ''}</div>
    ${slots.map(section).join('')}
  </section>`;
}

/** A food's page, as the board's third screen. */
export function nkFoodPage(day: string, t: DayTarget, i: number, e: Entry) {
  const pct = t.kcal ? Math.round((e.kcal / t.kcal) * 100) : 0;
  const bar = (k: string, label: string, g: number, tg: number) => `<li class="${k}"><span>${label}</span><b>${n1(g)} g</b><i><u style="--v:${Math.min(100, Math.round((g / (tg || 1)) * 100))}%"></u></i></li>`;
  const s = ctx.get();
  const sex = s.profile?.sex ?? 'm', age = s.profile?.age ?? 30;
  const micros = MICROS.flatMap((m) => { const v = e.m?.[m.key]; return m.limit || v == null ? [] : [{ m, p: (v / m.ref(sex, age)) * 100 }]; })
    .sort((a, b) => b.p - a.p).slice(0, 6);
  const per100 = e.g > 0 ? Math.round((e.kcal / e.g) * 100) : null;
  return `<div class="nk-page">
    <div class="nk-hero">${foodArt(e.name, [e.name], 'nk-hp')}</div>
    <div class="nk-pt"><div><h2>${esc(e.name)}</h2><small>${day === ctx.today() ? 'azi' : esc(dayShort(day))}</small></div><span class="nk-badge"><b>${pct}%</b><small>din zi</small></span></div>
    ${e.g > 0 ? `<div class="nk-srv"><span>Cantitate</span>${stepper(i, e)}</div>` : ''}
    <div class="nk-card nk-nut"><div class="nk-kc">${NK.flame}<b>${n0(e.kcal)}</b><small>kcal</small></div>
      <ul>${bar('p', 'Proteine', e.p, t.p)}${bar('c', 'Carbohidrați', e.c, t.c)}${bar('f', 'Grăsimi', e.f, t.f)}${bar('fi', 'Fibre', e.fiber, t.fiberMin)}</ul></div>
    <div class="nk-3"><div><small>Gramaj</small><b>${e.g ? `${n0(e.g)} g` : '—'}</b></div><div><small>Densitate</small><b>${per100 == null ? '—' : `${per100} kcal`}</b><small>la 100 g</small></div><div><small>Proteine</small><b>${t.p ? Math.round((e.p / t.p) * 100) : 0}%</b><small>din țintă</small></div></div>
    ${micros.length ? `<h3 class="nk-mh3">Micronutrienți</h3><ul class="nk-mic">${micros.map((x) => `<li><span>${esc(x.m.name)}</span><i><u style="--v:${Math.min(100, Math.round(x.p))}%"></u></i><b>${Math.round(x.p)}%</b></li>`).join('')}</ul>` : ''}
    <div class="nk-dbtn"><button class="ghost" data-ent="${i}:${e.id}">Modifică</button><button class="ghost" data-del="${i}:${e.id}">Șterge</button></div>
  </div>`;
}

/** The amount after one − or + on a food. */
export function nkStep(e: Entry, dir: number): Entry {
  if (!(e.g > 0)) return e;
  const step = e.pg && e.pg > 0 ? e.pg / 2 : 25;
  const g = Math.max(step, Math.round((e.g + dir * step) / step) * step);
  return rescale(e, g);
}

/** One advice from the day as it stands: first food, fibre, protein, water. */
export function nkAdvice(d: string, t: DayTarget, sum: Sum) {
  const s = ctx.get();
  if (sum.kcal === 0) return 'Notează prima masă a zilei: totalurile și recomandările pornesc de la ea.';
  if (sum.fiber < t.fiberMin * 0.6) return `Pune legume la masa următoare (≥ 400 g pe zi): ai ${n0(sum.fiber)} g fibre din ${n0(t.fiberMin)} g.`;
  if (t.p - sum.p > 30) return `Mai ai ${n0(t.p - sum.p)} g de proteine până la țintă. Pune o sursă slabă la masa următoare.`;
  const w = waterOn(d), wt = waterTarget(latestKg(), s.waterMlKg);
  if (d === ctx.today() && w < wt * 0.6) return `Ai băut ${n1(w / 1000)} L din ${n1(wt / 1000)} L. Un pahar de apă acum te ajută și la foame.`;
  return 'Ziua arată bine. Păstrează ritmul la mesele rămase.';
}
