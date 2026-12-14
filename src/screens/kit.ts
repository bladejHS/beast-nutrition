/* The Acasă board (2026-12-14, the user sent the "NutriKit" board: "implementează această interfață în NUTRIX").
   Name stays NUTRIX. Greeting with the streak badge, the calorie ring, the three macros, four small tiles (water,
   streak, meals, average), the hydration card, "Ce să mănânc acum?" and the day's journal. Every number comes from
   the journal and the plan. */
import { ctx, dayShort, esc, n0, n1 } from '../app.ts';
import type { DayTarget } from '../logic/calc.ts';
import { addDays } from '../logic/review.ts';
import { dayMeals, totals, type Entry } from '../logic/store.ts';
import { waterTarget } from '../logic/wellness.ts';
import { latestKg } from './state.ts';
import { waterOn } from './fuel.ts';
import { logStreak } from './streak.ts';
import { userName, type FalcoSlot } from './falco.ts';
import { foodArt } from './foodart.ts';

type Sum = ReturnType<typeof totals>;

const SV = (d: string) => `<svg class="nk-i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const NK = {
  flame: SV('<path fill="currentColor" d="M12.5 2c.6 3.6 5.5 6.3 5.5 11.4A6 6 0 0 1 6 13.6c0-2.6 1.2-4.4 2.7-5.8.3 1.6 1.1 2.6 2.2 3.1C10.9 8.1 11.2 4.8 12.5 2z"/>'),
  drop: SV('<path fill="currentColor" d="M12 2.5c2.8 4 6 7.4 6 11.2a6 6 0 0 1-12 0C6 9.9 9.2 6.5 12 2.5z"/>'),
  plate: SV('<circle cx="12" cy="12" r="6.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="currentColor" opacity=".35"/><path fill="currentColor" d="M2.6 3h1.1v4h.7V3h1.1v4h.7V3h1.1v5a2 2 0 0 1-1.4 1.9V21H4V9.9A2 2 0 0 1 2.6 8zM20 3c1.2.7 1.6 2.4 1.6 4.8 0 1.4-.6 2.3-1.6 2.6V21h-1.5V3z"/>'),
  bars: SV('<path fill="currentColor" d="M3.5 14h3.6v7H3.5zm6.7-5h3.6v12h-3.6zm6.7-5h3.6v17h-3.6z"/>'),
  gear: SV('<path fill="currentColor" fill-rule="evenodd" d="M10.3 2h3.4l.5 2.6 1.8.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.8 2.6.5v3.4l-2.6.5-.8 1.8 1.5 2.2-2.4 2.4-2.2-1.5-1.8.8-.5 2.6h-3.4l-.5-2.6-1.8-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.8L2 13.7v-3.4l2.6-.5.8-1.8-1.5-2.2 2.4-2.4 2.2 1.5 1.8-.8zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"/>'),
  bulb: SV('<path fill="currentColor" d="M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.6.4.9 1 .9 1.7V17h5.8v-1c0-.7.3-1.3.9-1.7A6.5 6.5 0 0 0 12 2.5z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M9.4 19.6h5.2M10.4 22h3.2"/>'),
  chev: SV('<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M9.5 5.5 16 12l-6.5 6.5"/>'),
  down: SV('<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M6.5 9.5 12 15l5.5-5.5"/>'),
  plus: SV('<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M12 5.5v13M5.5 12h13"/>'),
  sun: SV('<circle cx="12" cy="12" r="4.2" fill="currentColor"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"/>'),
  rise: SV('<path fill="currentColor" d="M6.5 16a5.5 5.5 0 0 1 11 0z"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M2.5 19h19M12 5v2.6M4.6 9.2l1.9 1.6M19.4 9.2l-1.9 1.6"/>'),
  moon: SV('<path fill="currentColor" d="M14.5 2.6A9.5 9.5 0 1 0 21.4 15 7.6 7.6 0 0 1 14.5 2.6z"/>'),
  check: SV('<circle cx="12" cy="12" r="10" fill="currentColor"/><path fill="none" stroke="#0d0b16" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M7.2 12.3l3.1 3.1 6.5-6.6"/>'),
};

function greet() { const h = new Date().getHours(); return h < 5 ? 'Noapte bună' : h < 11 ? 'Bună dimineața' : h < 18 ? 'Bună ziua' : 'Bună seara'; }

/** Greeting, the name (a tap changes it), one line on how the day goes, and the streak badge (a tap opens the calendar). */
export function nkHead(logged: number, total: number, over: boolean) {
  const name = userName();
  const n = logStreak();
  const line = over ? 'Ai trecut de ținta de calorii. Ușor la mesele rămase.'
    : logged === 0 ? 'Notează prima masă a zilei 🍽️'
    : logged >= total ? 'Toate mesele sunt notate. Bravo! ✅'
    : 'Început bun! Notează și celelalte mese 🍽️';
  return `<header class="nk-head">
    <div class="nk-hi"><span>${greet()},</span><button class="nk-name" data-fz="name">${name ? esc(name) : 'Campionule'} <i aria-hidden="true">👋</i></button><p>${line}</p></div>
    <button class="nk-streak${n ? ' on' : ''}" data-stk="open" aria-label="Calendarul zilelor: ${n} ${n === 1 ? 'zi' : 'zile'} la rând">${NK.flame}<b>${n}</b><small>${n === 1 ? 'ZI' : 'ZILE'}</small></button>
  </header>`;
}

/** The calorie ring: the share of the target in small, the calories eaten in big, what is left in coral. */
export function nkRing(t: DayTarget, sum: Sum) {
  const pct = t.kcal ? Math.round((sum.kcal / t.kcal) * 100) : 0;
  const f = Math.min(1, sum.kcal / (t.kcal || 1));
  const left = t.kcal - sum.kcal;
  return `<section class="nk-ring${left < 0 ? ' over' : ''}" role="img" aria-label="${n0(sum.kcal)} din ${n0(t.kcal)} kcal, ${pct}%">
    <svg viewBox="0 0 200 200"><defs><linearGradient id="nkG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2fb8a"/><stop offset="1" stop-color="#5fc23a"/></linearGradient></defs>
      <circle class="trk" cx="100" cy="100" r="84"/><circle class="arc" data-ring="nk-k" data-to="${f.toFixed(3)}" cx="100" cy="100" r="84" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>
    <div><small><span data-count="nk-pct" data-to="${pct}">${pct}</span>%</small><b data-count="nk-kcal" data-to="${Math.round(sum.kcal)}">${n0(sum.kcal)}</b><span>/ ${n0(t.kcal)} kcal</span>
      <em>${left >= 0 ? `${n0(left)} kcal rămase` : `${n0(-left)} kcal peste`}</em></div>
  </section>`;
}

/** Protein, carbs and fat: grams eaten, the target under them, and a bar. */
export function nkMacros(t: DayTarget, sum: Sum) {
  const col = (k: string, v: number, tg: number, label: string) => `<div class="nk-m ${k}${v >= tg * 0.95 && v > 0 ? ' done' : ''}">
    <b><span data-count="nk-${k}" data-fmt="1" data-to="${v.toFixed(1)}">${n1(v)}</span><small>g</small></b><span>${label}</span><small>din ${n0(tg)} g</small>
    <i><u data-bar="nk-${k}b" data-to="${Math.min(1, v / (tg || 1)).toFixed(3)}"></u></i></div>`;
  return `<section class="nk-card nk-macros">${col('p', sum.p, t.p, 'PROTEINE')}${col('c', sum.c, t.c, 'CARBO')}${col('f', sum.f, t.f, 'GRĂSIMI')}</section>`;
}

/** Average calories of the last seven finished days with food written down. */
function avgKcal() {
  const s = ctx.get();
  const today = ctx.today();
  let sum = 0, n = 0;
  for (let i = 1; i <= 7; i++) { const k = totals(dayMeals(s, addDays(today, -i))).kcal; if (k > 0) { sum += k; n++; } }
  return n ? sum / n : null;
}

/** The four small tiles under the macros. */
export function nkTiles(d: string, logged: number, total: number) {
  const s = ctx.get();
  const w = waterOn(d), wt = waterTarget(latestKg(), s.waterMlKg);
  const n = logStreak();
  const avg = avgKcal();
  const tile = (k: string, ic: string, v: string, label: string, sub: string, attr: string) => `<button class="nk-tile ${k}" ${attr}>${ic}<b>${v}</b><span>${label}</span><small>${sub}</small></button>`;
  return `<section class="nk-tiles">
    ${tile('w', NK.drop, n0(w), 'APĂ', `/ ${n0(wt)} ml`, 'data-f="drink" data-v="250" aria-label="Adaugă 250 ml de apă"')}
    ${tile('s', NK.flame, `${n}z`, 'SERIE', n === 1 ? 'zi' : 'zile', 'data-stk="open"')}
    ${tile('m', NK.plate, `${logged}/${total}`, 'MESE', 'notate', 'data-nk="log"')}
    ${tile('a', NK.bars, avg == null ? '—' : n0(avg), 'MEDIE', 'kcal/zi', 'data-tab="corp"')}
  </section>`;
}

/** Hydration: the water of the day against its target, two quick glasses, the gear opens the water settings. */
export function nkWater(d: string) {
  const s = ctx.get();
  const w = waterOn(d), wt = waterTarget(latestKg(), s.waterMlKg);
  const p = wt ? Math.round((w / wt) * 100) : 0;
  const today = d === ctx.today();
  return `<section class="nk-card nk-water">
    <div class="nk-wh"><span>${NK.drop}HIDRATARE</span><b>${p}%</b><button class="nk-gear" data-tab="fuel" data-sub="water" aria-label="Setările pentru apă">${NK.gear}</button></div>
    <p class="nk-wn"><b data-count="nk-w" data-to="${Math.round(w)}">${n0(w)}</b> / ${n0(wt)} ml</p>
    <i class="nk-wbar"><u data-bar="nk-wb" data-to="${Math.min(1, w / (wt || 1)).toFixed(3)}"></u></i>
    ${today ? '<div class="nk-wbtn"><button data-f="drink" data-v="250">+ 250 ml</button><button data-f="drink" data-v="500">+ 500 ml</button></div>' : ''}
  </section>`;
}

/** The card that opens the suggestion for what to eat next. */
export function nkNext(hint: string) {
  return `<button class="nk-card nk-next" data-az="next"><span class="nk-bulb">${NK.bulb}</span><span><b>Ce să mănânc acum?</b><small>${esc(hint)}</small></span>${NK.chev}</button>`;
}

const mealIcon = (time: string) => { const h = Number(time.split(':')[0] ?? 12); return h < 11 ? NK.sun : h < 17 ? NK.rise : NK.moon; };

function entryLine(e: Entry, i: number) {
  return `<div class="nk-ent"><button class="ent-b" data-ent="${i}:${e.id}" aria-label="Modifică ${esc(e.name)}"><b>${esc(e.name)}</b><small>${e.g ? `${n0(e.g)} g · ` : ''}${n0(e.kcal)} kcal · P ${n0(e.p)} · C ${n0(e.c)} · G ${n0(e.f)}</small></button><button class="xs" data-del="${i}:${e.id}" aria-label="Șterge ${esc(e.name)}">×</button></div>`;
}

/** The meal's card, as on the board's meal page: the plate big, its calories, and a bar per nutrient for its share
 *  of the meal's calories. Planned meals show the plan's numbers, logged ones what was written down. */
function mealCard(title: string, names: string[], m: { kcal: number; p: number; c: number; f: number } | null, planned: boolean) {
  if (!m) return '';
  const kcal = m.kcal || 1;
  const bar = (k: string, label: string, g: number, kc: number) => `<li class="${k}"><span>${label}</span><b>${n0(g)} g</b><i><u style="--v:${Math.min(100, Math.round((g * kc / kcal) * 100))}%"></u></i></li>`;
  return `<div class="nk-meal"><div class="nk-mh">${foodArt(title, names, 'nk-big')}<div><small>${planned ? 'Planificat' : 'Notat'}</small><b>${n0(m.kcal)}</b><span>kcal</span></div></div>
    <ul class="nk-mn">${bar('p', 'Proteine', m.p, 4)}${bar('c', 'Carbohidrați', m.c, 4)}${bar('f', 'Grăsimi', m.f, 9)}</ul></div>`;
}

/** The day's journal, as the board's "Today's log": one row per meal, a tap opens its foods. */
export function nkLog(d: string, slots: FalcoSlot[], open: Set<string>, addTo: number) {
  const s = ctx.get();
  const journal = dayMeals(s, d);
  const today = ctx.today();
  const label = d === today ? 'Astăzi' : d === addDays(today, -1) ? 'Ieri' : esc(dayShort(d));
  const row = (x: FalcoSlot, k: number) => {
    const list = journal[x.i] ?? [];
    const sum = totals([list]);
    const done = x.mealDone || list.length > 0;
    const names = list.length ? list.map((e) => e.name) : x.planned;
    const sub = names.length ? names.slice(0, 3).join(' + ') : `Adaugă la ${x.title}`;
    const right = list.length ? `${n0(sum.kcal)} kcal` : x.goal ? `${n0(x.goal.kcal)} kcal` : '';
    return `<li class="nk-row${done ? ' done' : ''}" style="--i:${k}"><details data-row="${x.key}" ${open.has(x.key) ? 'open' : ''}>
      <summary><span class="nk-ric${names.length ? ' art' : ''}">${names.length ? foodArt(x.title, names, 'nk') : mealIcon(x.time)}${done && names.length ? `<i class="nk-ok">${NK.check}</i>` : done ? NK.check : ''}</span><span class="nk-rb"><b>${esc(x.title)} <em>${esc(x.time)}</em></b><small>${esc(sub)}</small></span><span class="nk-rk${list.length ? '' : ' plan'}">${right}</span>${NK.down}</summary>
      <div class="nk-det">${names.length ? mealCard(x.title, names, list.length ? sum : x.goal, !list.length) : ''}${list.map((e) => entryLine(e, x.i)).join('')}
        <div class="nk-dbtn">${x.mi >= 0 && !x.mealDone ? `<button class="primary" data-az="eat" data-m="${x.mi}">Am mâncat masa planificată</button>` : ''}${x.mi >= 0 && x.mealDone ? `<button class="ghost" data-az="uneat" data-m="${x.mi}">Scoate din jurnal</button>` : ''}<button class="ghost" data-add="${x.i}">Adaugă la ${esc(x.title)}</button></div></div>
    </details></li>`;
  };
  return `<section class="nk-log" id="nk-log"><div class="nk-lh"><h2>JURNALUL ZILEI</h2><button class="nk-pick" data-fz="days">${label}${NK.down}</button></div>
    <ol>${slots.map(row).join('')}</ol>
    <button class="nk-addm" data-add="${addTo}">${NK.plus}Adaugă mâncare</button></section>`;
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

