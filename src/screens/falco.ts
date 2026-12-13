/* The Acasă board (2026-12-13, the user sent the "FALCO NUTRITION" board for NUTRIX: "1 la 1", name stays NUTRIX).
   Hero with the greeting, the day's ring and macros, the meals as photo cards, the nutrition summary, the weight with
   its week, the weekly goal and one advice read from the day. Every number comes from the journal and the plan. */
import { ctx, dayShort, esc, n0, n1 } from '../app.ts';
import type { DayTarget } from '../logic/calc.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { dayMeals, totals, type Entry } from '../logic/store.ts';
import { waterTarget } from '../logic/wellness.ts';
import { dayFuel, latestKg } from './state.ts';
import { waterOn } from './fuel.ts';

export interface FalcoSlot { key: string; i: number; time: string; title: string; tag: string; goal: { kcal: number; p: number; c: number; f: number } | null; mealDone: boolean; mi: number; planned: string[] }
type Sum = ReturnType<typeof totals>;

const NAME_KEY = 'bn:name';
export const userName = () => { try { return localStorage.getItem(NAME_KEY)?.trim() || ''; } catch { return ''; } };
const base = () => import.meta.env.BASE_URL;

const SV = (d: string, cls = '') => `<svg class="fz-i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const FZ = {
  flame: SV('<path fill="currentColor" d="M12.5 2c.6 3.6 5.5 6.3 5.5 11.4A6 6 0 0 1 6 13.6c0-2.6 1.2-4.4 2.7-5.8.3 1.6 1.1 2.6 2.2 3.1C10.9 8.1 11.2 4.8 12.5 2z"/>'),
  bell: SV('<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2H4.4zM10 20.6a2 2 0 0 0 4 0M12 3v2"/>'),
  user: SV('<circle cx="12" cy="9" r="4" fill="currentColor"/><path fill="currentColor" d="M4.5 20.6c.8-4 3.8-6 7.5-6s6.7 2 7.5 6z"/>'),
  dumb: SV('<path fill="currentColor" d="M2 10h2V8h2.5v8H4v-2H2zm20 0h-2V8h-2.5v8H20v-2h2zM7.5 6.5h2.5v11H7.5zm6.5 0h2.5v11H14zM10 11h4v2h-4z"/>'),
  wheat: SV('<path fill="currentColor" d="M11.2 22V11.5h1.6V22zM12 2.5c1.3 1 1.6 2.6.7 4L12 7.4l-.7-.9c-.9-1.4-.6-3 .7-4zM7.6 6.3c1.6.1 2.8 1.2 3 2.8l.1 1.1-1.1-.2C8 9.6 7 8.2 7.6 6.3zm8.8 0c.6 1.9-.4 3.3-2 3.7l-1.1.2.1-1.1c.2-1.6 1.4-2.7 3-2.8zM7.4 10.6c1.6.1 2.8 1.2 3 2.8l.1 1.1-1.1-.2c-1.6-.4-2.6-1.8-2-3.7zm9.2 0c.6 1.9-.4 3.3-2 3.7l-1.1.2.1-1.1c.2-1.6 1.4-2.7 3-2.8z"/>'),
  drop: SV('<path fill="currentColor" d="M12 2.5c2.8 4 6 7.4 6 11.2a6 6 0 0 1-12 0C6 9.9 9.2 6.5 12 2.5z"/>'),
  fork: SV('<path fill="currentColor" d="M6 2h1.5v6.5h1V2H10v6.5h1V2h1.5v8a3 3 0 0 1-2.2 2.9V22H8.2v-9.1A3 3 0 0 1 6 10zm11.5 0C19.4 3 20 5.8 20 9.5c0 2-.9 3.3-2.5 3.6V22h-2.2V2z"/>'),
  arrow: SV('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 12h15M13.5 6l6 6-6 6"/>'),
  check: SV('<circle cx="12" cy="12" r="11" fill="currentColor"/><path fill="none" stroke="#0b0b0b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M7 12.4l3.3 3.3L17.2 8.8"/>'),
  sun: SV('<circle cx="12" cy="12" r="4.2" fill="currentColor"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"/>'),
  rise: SV('<path fill="currentColor" d="M6.5 16a5.5 5.5 0 0 1 11 0z"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M2.5 19h19M12 5v2.6M4.6 9.2l1.9 1.6M19.4 9.2l-1.9 1.6M2.8 15.5h1.8M19.4 15.5h1.8"/>'),
  moon: SV('<path fill="currentColor" d="M14.5 2.6A9.5 9.5 0 1 0 21.4 15 7.6 7.6 0 0 1 14.5 2.6z"/>'),
  bars: SV('<path fill="currentColor" d="M3 12h4v9H3zm7-6h4v15h-4zm7 3h4v12h-4z"/>'),
  trend: SV('<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M3 17l6-6 4 4 8-8M15 7h6v6"/>'),
  target: SV('<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 12l7-7M16 4.5h3.5V8"/>'),
  bulb: SV('<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M9 17.5h6M9.5 20.5h5M12 3.5a6 6 0 0 0-3.4 11c.5.4.9 1 .9 1.7v1.3h5v-1.3c0-.7.4-1.3.9-1.7A6 6 0 0 0 12 3.5z"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M12 .8v1M3.6 4.3l.8.7M20.4 4.3l-.8.7M1.5 11h1M21.5 11h1"/>'),
  trophy: SV('<path fill="currentColor" d="M7 3h10v2h3.5v2.5a4.5 4.5 0 0 1-3.9 4.5A5 5 0 0 1 13 14.8V17h3v2.5H8V17h3v-2.2A5 5 0 0 1 7.4 12 4.5 4.5 0 0 1 3.5 7.5V5H7zM5.2 6.7v.8a2.8 2.8 0 0 0 1.9 2.6A9 9 0 0 1 7 6.7zm13.6 0H17a9 9 0 0 1-.1 3.4 2.8 2.8 0 0 0 1.9-2.6zM6.5 20.5h11V22h-11z"/>'),
  plus: SV('<path stroke="currentColor" stroke-width="2.6" stroke-linecap="round" d="M12 5v14M5 12h14"/>'),
  chev: SV('<path fill="currentColor" d="M7 9.5h10L12 15z"/>'),
};

function greet() { const h = new Date().getHours(); return h < 5 ? 'Noapte bună' : h < 11 ? 'Bună dimineața' : h < 18 ? 'Bună ziua' : 'Bună seara'; }

/** Hero: the eagle, the name, the bell (the streak calendar) and the avatar (Setări), the greeting over the photo. */
export function fzHero(logged: boolean) {
  const name = userName();
  return `<section class="fz-hero">
    <img class="fz-hero-ph" src="${base()}ui/falco/hero.webp" alt="" width="864" height="788" decoding="async" fetchpriority="high">
    <header class="fz-top"><div class="fz-brand"><img src="${base()}splash/eagle.png" alt="" width="248" height="236"><div><b>NUTRIX</b><small>TRACK · PLAN · PERFORM</small></div></div>
      <button class="fz-bell${logged ? '' : ' dot'}" data-stk="open" aria-label="Calendarul zilelor">${FZ.bell}</button><button class="fz-av" data-tab="fuel" aria-label="Setări">${FZ.user}</button></header>
    <div class="fz-hi"><span>${greet()},</span><button class="fz-name" data-fz="name">${name ? `${esc(name)}!` : 'Campionule!'}</button>
      <p>„Disciplina în nutriție<br>construiește performanța.”</p></div>
  </section>`;
}

/** The day's ring (calories against the target) and the four macros, with one bar under them. */
export function fzMacros(t: DayTarget, sum: Sum) {
  const pct = t.kcal ? Math.round((sum.kcal / t.kcal) * 100) : 0;
  const f = Math.min(1, sum.kcal / (t.kcal || 1));
  const hit = Math.abs(sum.kcal - t.kcal) <= t.kcal * 0.05 && sum.kcal > 0;
  const col = (k: string, ic: string, v: number, tg: number, unit: string, label: string) => {
    const done = v >= tg * 0.95 && v > 0;
    return `<div class="fz-mc ${k}${done ? ' done' : ''}">${ic}<b><span data-count="fz-${k}" data-to="${Math.round(v)}">${n0(v)}</span><small> / ${n0(tg)}${unit}</small></b><span>${label}</span></div>`;
  };
  return `<section class="fz-card fz-macros${hit ? ' hit' : ''}">
    <div class="fz-ring" role="img" aria-label="${pct}% din ținta zilnică"><svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="44"/><circle class="arc" data-ring="fz-k" data-to="${f.toFixed(3)}" cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>
      <div><b><span data-count="fz-pct" data-to="${pct}">${pct}</span>%</b><small>Țintă zilnică</small></div></div>
    <div class="fz-mcs">${col('k', FZ.flame, sum.kcal, t.kcal, '', 'Calorii')}${col('p', FZ.dumb, sum.p, t.p, ' g', 'Proteine')}${col('c', FZ.wheat, sum.c, t.c, ' g', 'Carbohidrați')}${col('f', FZ.drop, sum.f, t.f, ' g', 'Grăsimi')}
      <i class="fz-bar"><u data-bar="fz-kb" data-to="${f.toFixed(3)}"></u></i></div>
  </section>`;
}

const mealIcon = (time: string) => { const h = Number(time.split(':')[0] ?? 12); return h < 11 ? FZ.sun : h < 17 ? FZ.rise : FZ.moon; };
const mealPhoto = (time: string) => { const h = Number(time.split(':')[0] ?? 12); return h < 11 ? 'breakfast' : h < 17 ? 'lunch' : 'dinner'; };

function entryLine(e: Entry, i: number) {
  return `<div class="fz-ent"><button class="ent-b" data-ent="${i}:${e.id}" aria-label="Modifică ${esc(e.name)}"><b>${esc(e.name)}</b><small>${e.g ? `${n0(e.g)} g · ` : ''}${n0(e.kcal)} kcal · P ${n0(e.p)} g · C ${n0(e.c)} g · G ${n0(e.f)} g</small></button><button class="xs" data-del="${i}:${e.id}" aria-label="Șterge ${esc(e.name)}">×</button></div>`;
}

/** The day's meals as photo cards; a tap opens the foods (edit, delete, add, eat the planned meal). */
export function fzMeals(d: string, slots: FalcoSlot[], open: Set<string>) {
  const s = ctx.get();
  const journal = dayMeals(s, d);
  const card = (x: FalcoSlot, k: number) => {
    const list = journal[x.i] ?? [];
    const sum = totals([list]);
    const goal = x.goal?.kcal ?? 0;
    const frac = goal ? Math.min(1, sum.kcal / goal) : list.length ? 1 : 0;
    const done = x.mealDone || (list.length > 0 && (!goal || sum.kcal >= goal * 0.85));
    const names = list.length ? list.map((e) => e.name) : x.planned;
    const shownK = list.length ? sum : x.goal ? { kcal: x.goal.kcal, p: x.goal.p, c: x.goal.c, f: x.goal.f } : null;
    const st = done ? `<span class="fz-st fz-ok">${FZ.check}</span>` : `<span class="fz-st" role="img" aria-label="${Math.round(frac * 100)}%"><svg viewBox="0 0 36 36"><circle class="trk" cx="18" cy="18" r="14"/><circle class="arc" data-ring="fz-m${x.key}" data-to="${frac.toFixed(3)}" cx="18" cy="18" r="14" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg></span>`;
    return `<li class="fz-meal${done ? ' done' : ''}${list.length ? '' : ' empty'}" style="--i:${k}"><details data-row="${x.key}" ${open.has(x.key) ? 'open' : ''}>
      <summary><span class="fz-mph"><img src="${base()}ui/falco/${mealPhoto(x.time)}.webp" alt="" loading="lazy" decoding="async" width="372" height="236"></span>
        <span class="fz-mb"><span class="fz-mt">${mealIcon(x.time)}<b>${esc(x.title)}</b><em>${esc(x.time)}</em></span><small>${names.length ? esc(names.slice(0, 3).join(' + ')) : 'Nimic încă. Apasă ca să adaugi.'}</small></span>
        <span class="fz-mk">${shownK ? `<b>${n0(shownK.kcal)} kcal</b><small>P: ${n0(shownK.p)}g&nbsp; C: ${n0(shownK.c)}g&nbsp; G: ${n0(shownK.f)}g</small>` : ''}</span>${st}</summary>
      <div class="fz-mdet">${list.map((e) => entryLine(e, x.i)).join('')}
        <div class="fz-mbtn">${x.mi >= 0 && !x.mealDone ? `<button class="primary" data-az="eat" data-m="${x.mi}">Am mâncat masa planificată</button>` : ''}${x.mi >= 0 && x.mealDone ? `<button class="ghost" data-az="uneat" data-m="${x.mi}">Scoate din jurnal</button>` : ''}<button class="ghost" data-add="${x.i}">Adaugă la ${esc(x.title)}</button></div></div>
    </details></li>`;
  };
  return `<section class="fz-sec"><div class="fz-h">${FZ.fork}<h2>Mesele zilei</h2><button class="fz-lnk" data-tab="mese">Vezi toate ${FZ.arrow}</button></div>
    <ol class="fz-meals">${slots.map(card).join('')}</ol></section>`;
}

/** The four bars of the day (calories, protein, carbs, fat against their targets), and the day picker. */
function summary(d: string, t: DayTarget, sum: Sum) {
  const bar = (k: string, v: number, tg: number, label: string) => {
    const p = tg ? Math.round((v / tg) * 100) : 0;
    return `<div class="fz-vb ${k}"><i><u data-bar="fz-v${k}" data-axis="y" data-to="${Math.min(1, v / (tg || 1)).toFixed(3)}"></u></i><b><span data-count="fz-vp${k}" data-to="${p}">${p}</span>%</b><small>${label}</small></div>`;
  };
  const today = ctx.today();
  const label = d === today ? 'Astăzi' : d === addDays(today, -1) ? 'Ieri' : esc(dayShort(d));
  return `<section class="fz-card fz-sum"><div class="fz-h fz-hs">${FZ.bars}<h3>Sumar nutrițional</h3><button class="fz-pick" data-fz="days">${label} ${FZ.chev}</button></div>
    <div class="fz-vbs">${bar('k', sum.kcal, t.kcal, 'Calorii')}${bar('p', sum.p, t.p, 'Proteine')}${bar('c', sum.c, t.c, 'Carbohidrați')}${bar('f', sum.f, t.f, 'Grăsimi')}</div></section>`;
}

/** The last weighing, the change since the one before, and this week's weighings as a line. */
function weight() {
  const s = ctx.get();
  const all = Object.entries(s.weights).sort(([a], [b]) => (a < b ? -1 : 1));
  const last = all.at(-1), prev = all.at(-2);
  const kg = last?.[1] ?? latestKg();
  const diff = last && prev ? last[1] - prev[1] : null;
  const since = prev && last ? (prev[0] === addDays(last[0], -1) ? 'față de ieri' : `față de ${esc(dayShort(prev[0]))}`) : 'prima cântărire';
  const mon = mondayOf(ctx.today());
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const pts = days.map((d, i) => ({ i, kg: s.weights[d] })).filter((p): p is { i: number; kg: number } => p.kg != null);
  const lo = Math.min(...pts.map((p) => p.kg), kg) - 0.6, hi = Math.max(...pts.map((p) => p.kg), kg) + 0.6;
  const X = (i: number) => 12 + i * 46, Y = (v: number) => 54 - ((v - lo) / (hi - lo || 1)) * 44;
  const line = pts.length > 1 ? `<path class="ln" pathLength="1" d="${pts.map((p, k) => `${k ? 'L' : 'M'}${X(p.i)},${Y(p.kg).toFixed(1)}`).join(' ')}"/>` : '';
  const area = pts.length > 1 ? `<path class="ar" d="M${X(pts[0]!.i)},60 ${pts.map((p) => `L${X(p.i)},${Y(p.kg).toFixed(1)}`).join(' ')} L${X(pts.at(-1)!.i)},60Z"/>` : '';
  const dots = pts.map((p, k) => `<circle class="${k === pts.length - 1 ? 'now' : ''}" cx="${X(p.i)}" cy="${Y(p.kg).toFixed(1)}" r="${k === pts.length - 1 ? 4.5 : 3.2}"/>`).join('');
  const nowLine = pts.length ? `<path class="vl" d="M${X(pts.at(-1)!.i)},${Y(pts.at(-1)!.kg).toFixed(1)}V60"/>` : '';
  return `<section class="fz-card fz-wt"><div class="fz-h fz-hs">${FZ.trend}<h3>Greutate &amp; progres</h3></div>
    <div class="fz-wt-n"><b><span data-count="fz-kg" data-fmt="1" data-to="${kg.toFixed(1)}">${n1(kg)}</span><small> kg</small></b>${diff == null ? `<em class="flat">${since}</em>` : `<em class="${diff <= 0 ? 'dn' : 'up'}"><strong>${diff <= 0 ? '↓' : '↑'} ${diff <= 0 ? '-' : '+'}${n1(Math.abs(diff))} kg</strong>${since}</em>`}</div>
    <button class="fz-chart" data-tab="corp" aria-label="Greutatea pe Rapoarte"><svg viewBox="0 0 300 64" preserveAspectRatio="none">${area}${nowLine}${line}${dots}</svg>
    <span class="fz-days">${days.map((d) => `<i>${esc(dayShort(d).slice(0, 2).replace(/^./, (c) => c.toUpperCase()))}</i>`).join('')}</span></button></section>`;
}

/** Days of this week with the plan kept: calories within 10 % of the day's target and protein at 90 % or more. */
function weekGoal() {
  const s = ctx.get();
  const today = ctx.today(), mon = mondayOf(today);
  let n = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(mon, i);
    if (d > today) break;
    const sum = totals(dayMeals(s, d)), t = dayFuel(d);
    if (sum.kcal > 0 && Math.abs(sum.kcal - t.kcal) <= t.kcal * 0.1 && sum.p >= t.p * 0.9) n++;
  }
  return n;
}

/** One advice from the day as it stands: fibre, then protein, then water. */
function advice(d: string, t: DayTarget, sum: Sum) {
  const s = ctx.get();
  if (sum.kcal === 0) return { txt: 'Notează prima masă a zilei: totalurile și recomandările pornesc de la ea.', go: 'data-add="0"' };
  if (sum.fiber < t.fiberMin * 0.6) return { txt: `Consumă mai multe legume (≥ 400 g/zi) pentru o digestie optimă și un aport crescut de fibre. Ai ${n0(sum.fiber)} g din ${n0(t.fiberMin)} g.`, go: 'data-add="0"' };
  if (t.p - sum.p > 30) return { txt: `Mai ai ${n0(t.p - sum.p)} g de proteine până la țintă. Pune o sursă slabă la masa următoare.`, go: 'data-add="0"' };
  const w = waterOn(d), wt = waterTarget(latestKg(), s.waterMlKg);
  if (d === ctx.today() && w < wt * 0.6) return { txt: `Ai băut ${n1(w / 1000)} L din ${n1(wt / 1000)} L. Un pahar de apă acum te ajută și la foame.`, go: 'data-f="drink" data-v="250"' };
  return { txt: 'Ziua arată bine. Păstrează ritmul la mesele rămase și dormi suficient.', go: 'data-tab="corp"' };
}

export function fzBottom(d: string, t: DayTarget, sum: Sum) {
  const n = weekGoal();
  const a = advice(d, t, sum);
  return `<div class="fz-two">${summary(d, t, sum)}${weight()}</div>
  <div class="fz-two">
    <section class="fz-card fz-goal${n >= 5 ? ' won' : ''}"><div class="fz-h fz-hs">${FZ.target}<h3>Obiective săptămânale</h3></div>
      <div class="fz-goal-n"><b><span data-count="fz-wg" data-to="${n}">${n}</span> / 7 <small>zile</small></b>${FZ.trophy}</div><small>Cu planul alimentar respectat</small><i class="fz-bar"><u data-bar="fz-wgb" data-to="${(n / 7).toFixed(3)}"></u></i></section>
    <button class="fz-card fz-tip" ${a.go}><span class="fz-h fz-hs">${FZ.bulb}<h3>Recomandarea zilei</h3></span><span class="fz-tip-t">${esc(a.txt)}</span>${FZ.arrow}</button>
  </div>`;
}

export function fzAction(el: HTMLElement): boolean {
  const a = el.dataset['fz'];
  if (!a) return false;
  if (a === 'name') {
    ctx.open(`<h2>Cum să te salut?</h2><p class="hint">Numele rămâne doar pe acest telefon.</p><input id="fzName" type="text" maxlength="24" value="${esc(userName())}" placeholder="Numele tău"><button class="primary wide" data-fz="name-ok">Salvează</button>`, 'Numele');
    return true;
  }
  if (a === 'name-ok') {
    const v = document.querySelector<HTMLInputElement>('#fzName')?.value.trim().slice(0, 24) ?? '';
    try { if (v) localStorage.setItem(NAME_KEY, v); else localStorage.removeItem(NAME_KEY); } catch { /* storage blocked */ }
    ctx.close(); ctx.render(); ctx.toast('Salvat.');
    return true;
  }
  return false;
}

/** The last seven days, for the summary's picker. */
export function fzDaysSheet(current: string) {
  const today = ctx.today();
  const rows = Array.from({ length: 7 }, (_, i) => addDays(today, -i)).map((d, i) => {
    const sum = totals(dayMeals(ctx.get(), d));
    return `<button class="fz-dayrow${d === current ? ' on' : ''}" data-fzday="${d}"><b>${i === 0 ? 'Astăzi' : i === 1 ? 'Ieri' : esc(dayShort(d))}</b><small>${d.slice(8)}.${d.slice(5, 7)}</small><em>${n0(sum.kcal)} kcal</em></button>`;
  }).join('');
  ctx.open(`<h2>Alege ziua</h2><div class="fz-days-l">${rows}</div>`, 'Alege ziua');
}
