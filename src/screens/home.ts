/* Acasă opens on the day's glass (2026-12-23): the calories left are the big number and the level of the liquid behind
   it. A tap on the number shows what was eaten instead. Under it the macros, four things done in one tap, then the
   label of the day: what kind of day it is and the training that made it so. */
import { ctx, dayLong, esc, n0, n1 } from '../app.ts';
import type { DayTarget } from '../logic/calc.ts';
import type { totals } from '../logic/store.ts';
import { BAND, fatRange, inBand } from '../logic/target.ts';
import { addDays } from '../logic/review.ts';
import { userName } from './days.ts';
import { glassHtml } from './glass.ts';
import { okRun } from './goals.ts';
import { photo } from './hero.ts';
import { ic, type IconName } from './icons.ts';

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
  const today = ctx.today();
  const long = dayLong(d);
  return d === today ? long : d === addDays(today, -1) ? `Ieri, ${long}` : d === addDays(today, 1) ? `Mâine, ${long}` : long;
}

export function homeHero(d: string, t: DayTarget, sum: Sum, addTo: number, weighed: number | null): string {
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
    ? `<p class="hm-n"><b data-count="em-ok" data-to="${kept}">${kept}</b></p><p class="hm-l" data-dry>${kept === 1 ? 'zi ținută' : 'zile ținute la rând'}, după reguli</p>`
    : `<button class="hm-n" data-em="eye" aria-label="${n0(showEaten ? sum.kcal : Math.abs(left))} ${line}. Atinge ca să vezi ${showEaten ? 'ce ți-a rămas' : 'cât ai mâncat'}"><b data-count="em-bal" data-to="${Math.round(showEaten ? sum.kcal : Math.abs(left))}">${n0(showEaten ? sum.kcal : Math.abs(left))}</b></button>
      <p class="hm-l" data-dry>${hit ? ic('check') : ''}${line}</p>`;
  const macro = (k: 'p' | 'c' | 'f', label: string) => {
    const val = sum[k], tg = t[k], ok = sum.kcal > 0 && inBand(k, val, tg);
    return `<div class="mac ${k}"><span>${label}${ok ? ic('check') : ''}</span><b>${n0(val)}<small> / ${n0(tg)} g</small></b><i class="track"><u data-bar="em-${k}" data-to="${Math.min(1, val / (tg || 1)).toFixed(3)}"></u></i></div>`;
  };
  const [fatLo, fatHi] = fatRange(t.kcal);
  const macros = track === 'none' ? ''
    : track === 'two' ? `<div class="hm-mac two" data-dry>${macro('p', 'Proteine')}<p class="hint">Carbohidrații și grăsimile sunt libere, cât timp grăsimea rămâne între ${fatLo} și ${fatHi} g. Azi ai ${n0(sum.f)} g.</p></div>`
      : `<div class="hm-mac" data-dry>${macro('p', 'Proteine')}${macro('c', 'Carbo')}${macro('f', 'Grăsimi')}</div>`;
  const act = (icon: IconName, label: string, attr: string, cls = '') => `<button class="${cls}" ${attr}><span>${ic(icon)}</span><em data-dry>${label}</em></button>`;
  return `<section class="hm">
    ${glassHtml('home', level, over ? 'over' : '')}
    <h1 class="sr">Acasă</h1>
    <div class="hm-top" data-dry><b class="wm" aria-hidden="true">${today ? 'Nutrix' : ''}</b><button class="hm-ask" data-az="next">${ic('dish')}Ce mănânc?</button><button class="av" data-fz="name" aria-label="Numele tău">${esc((userName() || 'N').slice(0, 1).toUpperCase())}</button></div>
    <button class="hm-day" data-fz="days"><span class="cap" data-dry>${esc(dayName(d))}</span>${ic('down')}</button>
    ${number}
    ${macros}
    <div class="hm-acts">${act('plus', 'Adaugă', `data-add="${addTo}"`, 'main')}${act('scan', 'Scanează', 'data-scan')}${today ? act('drop', '250 ml', 'data-f="drink" data-v="250" aria-label="Notează 250 ml de apă"') + act(weighed == null ? 'scale' : 'check', weighed == null ? 'Cântar' : `${n1(weighed)} kg`, 'data-az="weigh"') : ''}</div>
  </section>`;
}

/** The photo cards: each a habit, with today's number when there is one, and where to act on it. */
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
  return `<section class="shots" aria-label="Idei pentru azi">${cards.map((x) => `<button ${x.attr}><img src="${photo(x.photo)}" alt="" loading="lazy" decoding="async" style="object-position:${x.pos}"><span><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></span></button>`).join('')}</section>`;
}
