/* Acasă opens on the horizon of the day (2026-12-24): the calories left are the big number
   in the sky and the level of the sea under it, with the day's meals floating at their hours (screens/horizon.ts). A
   tap on the number shows what was eaten instead. Then the macros and four things done in one tap. */
import { ctx, dayLong, esc, n0, n1 } from '../app.ts';
import type { DayTarget } from '../logic/calc.ts';
import type { totals } from '../logic/store.ts';
import { BAND, fatRange, inBand } from '../logic/target.ts';
import { addDays } from '../logic/review.ts';
import { userName } from './days.ts';
import { okRun } from './goals.ts';
import { photo } from './hero.ts';
import { horizon, type Bead } from './horizon.ts';
import { ic, type IconName } from './icons.ts';
import { sect } from './parts.ts';

type Sum = ReturnType<typeof totals>;

/** What the big number shows; a tap switches it. */
let showEaten = false;
export function homeAction(el: HTMLElement): boolean {
  if (el.dataset['em'] !== 'eye') return false;
  showEaten = !showEaten;
  ctx.render();
  return true;
}

/** The day in the bar, once the big number has left the screen. */
export function homeBar(t: DayTarget, sum: Sum): string {
  if (ctx.get().track === 'none') return 'Acasă';
  const left = t.kcal - sum.kcal;
  return left >= 0 ? `${n0(left)} kcal rămase` : `${n0(-left)} kcal peste`;
}

function dayName(d: string): string {
  const today = ctx.today(), long = dayLong(d), short = long.replace(/^\S+ /, '');
  return d === addDays(today, -1) ? `Ieri, ${short}` : d === addDays(today, 1) ? `Mâine, ${short}` : long;
}

/** The day the scene was last drawn for: its entrance plays when the page opens and when the day changes. */
let drawn = '';

/** `kind`: what kind of day it is, already drawn. */
export function homeHero(d: string, t: DayTarget, sum: Sum, o: { addTo: number; weighed: number | null; kind: string; meals: Bead[] }): string {
  const track = ctx.get().track;
  const left = t.kcal - sum.kcal;
  // a target is a range (ch. 14): inside it nothing is "over"
  const hit = track !== 'none' && sum.kcal > 0 && inBand('kcal', sum.kcal, t.kcal);
  const over = left < 0 && !hit;
  const today = d === ctx.today();
  const kept = track === 'none' ? okRun() : 0;
  const level = track === 'none' ? Math.min(1, kept / 7) : left / (t.kcal || 1);
  const line = showEaten ? `kcal mâncate din ${n0(t.kcal)}`
    : hit ? `${left < 0 ? 'kcal peste' : 'kcal rămase'}, ești la țintă`
      : over ? `kcal peste ținta de ${n0(t.kcal)}`
        : `kcal rămase din ${n0(t.kcal)} ± ${BAND.kcal}`;
  const number = track === 'none'
    ? `<p class="hm-n"><b data-count="em-ok" data-to="${kept}">${kept}</b></p><p class="hm-l">${kept === 1 ? 'zi ținută' : 'zile ținute la rând'}, după reguli</p>`
    : `<button class="hm-n" data-em="eye" aria-label="${n0(showEaten ? sum.kcal : Math.abs(left))} ${line}. Atinge ca să vezi ${showEaten ? 'ce ți-a rămas' : 'cât ai mâncat'}"><b data-count="em-bal" data-to="${Math.round(showEaten ? sum.kcal : Math.abs(left))}">${n0(showEaten ? sum.kcal : Math.abs(left))}</b></button>
      <p class="hm-l">${hit ? ic('check') : ''}${line}</p>`;
  const macro = (k: 'p' | 'c' | 'f', label: string) => {
    const val = sum[k], tg = t[k], ok = sum.kcal > 0 && inBand(k, val, tg);
    return `<div class="mac ${k}"><span>${label}${ok ? ic('check') : ''}</span><b>${n0(val)}<small> / ${n0(tg)} g</small></b><i class="track"><u data-bar="em-${k}" data-to="${Math.min(1, val / (tg || 1)).toFixed(3)}"></u></i></div>`;
  };
  const [fatLo, fatHi] = fatRange(t.kcal);
  const macros = track === 'none' ? ''
    : track === 'two' ? `<div class="hm-mac two">${macro('p', 'Proteine')}<p class="hint">Carbohidrații și grăsimile sunt libere, cât timp grăsimea rămâne între ${fatLo} și ${fatHi} g. ${today ? 'Azi' : 'În ziua asta'} ai ${n0(sum.f)} g.</p></div>`
      : `<div class="hm-mac">${macro('p', 'Proteine')}${macro('c', 'Carbo')}${macro('f', 'Grăsimi')}</div>`;
  const act = (icon: IconName, label: string, attr: string) => `<button ${attr}>${ic(icon)}<span>${label}</span></button>`;
  const { light, scene, beads } = horizon(d, o.meals, level, today), enters = ctx.fresh || d !== drawn;
  drawn = d;
  return `<section class="hm${enters ? ' in' : ''}" style="${light}">
    ${scene}
    <h1 class="sr">Acasă</h1>
    <div class="hm-top"><b class="wm" aria-hidden="true">${today ? 'Nutrix' : ''}</b><button class="av" data-fz="name" aria-label="Numele tău">${esc((userName() || 'N').slice(0, 1).toUpperCase())}</button></div>
    <div class="hm-when"><button class="hm-day" data-fz="days"><span class="cap">${esc(dayName(d))}</span>${ic('down')}</button><button class="hm-kind" data-f="dayopen" data-v="${d}">${o.kind}</button></div>
    ${number}
    <div class="hm-sea" data-sea>${beads}</div>
    ${macros}
    <div class="hm-do">${today
      ? act('dish', 'Ce mănânc?', 'data-az="next"') + act('scan', 'Scanează', `data-scan="${o.addTo}"`) + act('drop', '250 ml', 'data-f="drink" data-v="250" aria-label="Notează 250 ml de apă"') + act(o.weighed == null ? 'scale' : 'check', o.weighed == null ? 'Cântar' : `${n1(o.weighed)} kg`, 'data-az="weigh"')
      : act('plus', 'Adaugă', `data-add="${o.addTo}"`) + act('scan', 'Scanează', `data-scan="${o.addTo}"`)}</div>
  </section>`;
}

/** Ideas for the day, each a photo with its words under it: a habit, today's number when there is one, where to act. */
export function photoCards(t: DayTarget, sum: Sum, addTo: number): string {
  const free = ctx.get().track === 'none';
  const pLeft = Math.max(0, Math.round(t.p - sum.p)), fLeft = Math.max(0, Math.round(t.fiberMin - sum.fiber));
  const cards: { photo: string; pos: string; title: string; sub: string; attr: string }[] = [
    { photo: 'steak', pos: '50% 45%', title: 'Proteină la fiecare masă', sub: free ? 'Cam 30 g de fiecare dată: carne, pește, ouă, lactate sau zer.' : pLeft ? `Mai ai ${pLeft} g până la ținta de azi.` : 'Ai atins proteina de azi.', attr: `data-add="${addTo}"` },
    { photo: 'plate', pos: '50% 62%', title: 'Farfuria care te ține sătul', sub: free ? 'Legume întâi, la fiecare masă.' : fLeft ? `Legume întâi: îți mai lipsesc ${fLeft} g de fibre.` : 'Fibrele de azi sunt atinse.', attr: 'data-az="next"' },
    { photo: 'prep', pos: '50% 70%', title: 'Mâine, gata de azi', sub: 'Planul face mesele și lista de cumpărături.', attr: 'data-tab="mese"' },
    { photo: 'berries', pos: '50% 40%', title: 'Gustarea cu proteine', sub: 'Iaurt grecesc și fructe de pădure.', attr: `data-add="${addTo}"` },
    { photo: 'flame', pos: '50% 40%', title: 'Gătește cu ce ai', sub: 'Rețete cu macronutrienții calculați.', attr: 'data-tab="cook"' },
    { photo: 'burger', pos: '50% 50%', title: 'Masa în oraș se notează', sub: 'Întreagă, fără vină: contează totalul săptămânii.', attr: `data-add="${addTo}"` },
  ];
  return `${sect('Idei pentru azi')}<section class="shots" aria-label="Idei pentru azi">${cards.map((x) => `<button ${x.attr}><span class="frame"><img src="${photo(x.photo)}" alt="" loading="lazy" decoding="async" style="object-position:${x.pos}"></span><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></button>`).join('')}</section>`;
}
