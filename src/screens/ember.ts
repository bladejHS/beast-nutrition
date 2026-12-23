/* NUTRIX "Bordeaux" (2026-12-22, the user sent a dark wallet board and twelve photos of food, the kitchen, the
   scale and an injection kit: "schimbă nutrix după design-ul ăsta, recreează fiecare tab ca să fie mai util, ușor de
   folosit și spectaculos, cu multe animații, și implementează aceste poze"). The board's grammar, in the app's words:
   a wine glow at the top, one big number with its unit dimmed, a strip that names today's plan, a panel of round
   shortcuts with the main one in crimson, a carousel of photo cards that each lead somewhere, a list of the day's meals
   read like transactions, and a floating pill for the tabs. Every tab opens on one of the photos with its own live
   number. Pictures and motion only: every number comes from the logic the screens already use. */
import { ctx, esc, n0, n1 } from '../app.ts';
import type { DayTarget } from '../logic/calc.ts';
import type { totals } from '../logic/store.ts';
import { BAND, fatRange, inBand, type BandKey } from '../logic/target.ts';
import { userName } from './falco.ts';
import { okRun } from './goals.ts';

type Sum = ReturnType<typeof totals>;
const BASE = import.meta.env.BASE_URL;
export const photo = (name: string) => `${BASE}photos/${name}.webp`;

const SV = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const LN = 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
export const EM = {
  scan: SV(`<path ${LN} d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 9v6M10 9v6M13.5 9v6M17 9v6"/>`),
  spark: SV(`<path ${LN} d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2"/><circle ${LN} cx="12" cy="12" r="2.6"/>`),
  eye: SV(`<path ${LN} d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle ${LN} cx="12" cy="12" r="2.8"/>`),
  down: SV(`<path ${LN} d="m7 10 5 5 5-5"/>`),
  chev: SV(`<path ${LN} d="m9.5 6 6 6-6 6"/>`),
  add: SV(`<path ${LN} d="M12 4.5v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14"/>`),
  drop: SV(`<path ${LN} d="M12 3.2c2.9 4 6 7.3 6 11a6 6 0 0 1-12 0c0-3.7 3.1-7 6-11z"/><path ${LN} d="M9.2 14.6a2.9 2.9 0 0 0 2.6 2.7"/>`),
  scale: SV(`<rect ${LN} x="3.5" y="3.5" width="17" height="17" rx="5"/><path ${LN} d="M8 10a5.5 5.5 0 0 1 8 0M12 12.6l1.7-2.6"/>`),
  plus: SV(`<path ${LN} d="M12 5v14M5 12h14"/>`),
};

/** The light of a tab: its photo under a wine veil, a small line, the title, one live number with its unit dimmed. */
export interface HeroIn {
  photo: string;
  /** CSS object-position of the photo. */
  pos?: string;
  kicker: string;
  title: string;
  big?: { v: number; dec?: boolean; unit: string; key: string; pre?: string };
  sub?: string;
  /** Up to three small facts under the number. */
  chips?: Array<[string, string]>;
  /** Tint of the veil (a peptide's own colour). */
  tint?: string;
}

export function emHero(h: HeroIn): string {
  const big = h.big
    ? `<p class="em-big">${h.big.pre ? `<em>${esc(h.big.pre)}</em>` : ''}<b data-count="em-${h.big.key}" data-to="${h.big.dec ? h.big.v.toFixed(1) : Math.round(h.big.v)}"${h.big.dec ? ' data-fmt="1"' : ''}>${h.big.dec ? n1(h.big.v) : n0(h.big.v)}</b><span>${esc(h.big.unit)}</span></p>`
    : '';
  const chips = h.chips?.length ? `<ul class="em-chips">${h.chips.map(([v, l]) => `<li><b>${esc(v)}</b><small>${esc(l)}</small></li>`).join('')}</ul>` : '';
  return `<header class="em-hero"${h.tint ? ` style="--tint:${esc(h.tint)}"` : ''}>
    <div class="em-ph"><img src="${photo(h.photo)}" alt="" decoding="async" fetchpriority="high" style="object-position:${esc(h.pos ?? '50% 50%')}"></div>
    <i class="em-wine" aria-hidden="true"></i><i class="em-sheen" aria-hidden="true"></i>
    <div class="em-in"><p class="em-k">${esc(h.kicker)}</p><h1 class="em-t">${esc(h.title)}</h1>${big}${h.sub ? `<p class="em-sub">${esc(h.sub)}</p>` : ''}${chips}</div>
  </header>`;
}

/** What the big number on Acasă shows; the eye switches it. */
let showEaten = false;
export function emEye(): boolean { showEaten = !showEaten; return true; }

/** The top of Acasă: the wine glow, the bar, the big number, the plan strip and the round shortcuts. */
export function emHome(d: string, t: DayTarget, sum: Sum, addTo: number, planLabel: string, weighed: number | null): string {
  const name = userName();
  const initial = (name || 'N').slice(0, 1).toUpperCase();
  const left = t.kcal - sum.kcal;
  const track = ctx.get().track;
  // a target is a range (ch. 14): inside it nothing is "over"
  const hit = track !== 'none' && sum.kcal > 0 && inBand('kcal', sum.kcal, t.kcal);
  const over = left < 0 && !hit && track !== 'none';
  const v = showEaten ? sum.kcal : Math.abs(left);
  const label = showEaten ? 'Calorii mâncate' : hit ? 'La țintă' : over ? 'Peste ținta zilei' : 'Calorii rămase';
  const today = d === ctx.today();
  const dot = (k: string, f: number) => `<i class="${k}" style="--f:${Math.min(1, f).toFixed(3)}"></i>`;
  const act = (k: string, ic: string, l: string, attr: string) => `<button class="em-a ${k}" ${attr}><span>${ic}</span><b>${l}</b></button>`;
  const kept = track === 'none' ? okRun() : 0;
  const top = track === 'none'
    ? `<button class="em-lbl" data-tab="fuel" aria-label="Schimbă cât de exact urmărești">Fără numărat ${EM.down}</button>
    <p class="em-bal run"><b data-count="em-ok" data-to="${kept}">${kept}</b><span>${kept === 1 ? 'zi ținută' : 'zile ținute la rând'}</span></p>
    <p class="em-of">după reguli, nu după calorii</p>`
    : `<button class="em-lbl" data-em="eye" aria-label="${showEaten ? 'Arată caloriile rămase' : 'Arată caloriile mâncate'}">${label}${EM.eye}</button>
    <p class="em-bal"><b data-count="em-bal" data-to="${Math.round(v)}">${n0(v)}</b><span>${hit && !showEaten ? (left < 0 ? 'kcal peste' : 'kcal rămase') : 'kcal'}</span></p>
    <button class="em-of" data-tab="mese">din ${n0(t.kcal)} ± ${BAND.kcal} ${EM.down}</button>`;
  const macro = (k: BandKey & ('p' | 'c' | 'f')) => {
    const lbl = { p: 'Proteine', c: 'Carbo', f: 'Grăsimi' }[k], val = sum[k], tg = t[k];
    return `<div class="${k}${sum.kcal > 0 && inBand(k, val, tg) ? ' in' : ''}"><span>${lbl}</span><b>${n0(val)}<small> / ${n0(tg)} g</small></b><i><u data-bar="em-${k}" data-to="${Math.min(1, val / (tg || 1)).toFixed(3)}"></u></i></div>`;
  };
  const [fatLo, fatHi] = fatRange(t.kcal);
  const macros = track === 'none' ? '' : track === 'two'
    ? `<div class="em-mac two">${macro('p')}<div class="free"><span>Carbo și grăsimi</span><b>Libere</b><small>grăsimi între ${fatLo} și ${fatHi} g, azi ${n0(sum.f)}</small></div></div>`
    : `<div class="em-mac">${macro('p')}${macro('c')}${macro('f')}</div>`;
  return `<section class="em-home${over && !showEaten ? ' over' : ''}${hit ? ' hit' : ''}">
    <i class="em-glow" aria-hidden="true"></i>
    <div class="em-bar">
      <button class="em-av" data-fz="name" aria-label="Numele tău">${esc(initial)}</button>
      <b class="em-wm">NUTRIX</b>
      <div class="em-pill"><button data-scan aria-label="Scanează un cod de bare">${EM.scan}</button><button data-az="next" aria-label="Ce mănânc acum">${EM.spark}</button></div>
    </div>
    ${top}
    <button class="em-card" data-tab="mese">
      <span class="em-cl">Planul zilei ${EM.chev}</span>
      <span class="em-cn">•••• ${esc(planLabel)}</span>
      <span class="em-dots" aria-hidden="true">${dot('p', sum.p / (t.p || 1))}${dot('c', sum.c / (t.c || 1))}${dot('f', sum.f / (t.f || 1))}</span>
    </button>
    <div class="em-acts">
      ${act('main', EM.add, 'Adaugă', `data-add="${addTo}"`)}
      ${act('', EM.scan, 'Scanează', 'data-scan')}
      ${today ? act('', EM.drop, '+250 ml', 'data-f="drink" data-v="250"') : ''}
      ${today ? act('', EM.scale, weighed != null ? `${n1(weighed)} kg` : 'Cântar', 'data-az="weigh"') : ''}
    </div>
    ${macros}
  </section>`;
}

interface Slide { photo: string; pos?: string; title: string; sub: string; attr: string; cta: string }

/** The photo cards under the shortcuts: each one a habit, with today's number when there is one, and where to act. */
export function emCarousel(t: DayTarget, sum: Sum, addTo: number): string {
  const free = ctx.get().track === 'none';
  const pLeft = Math.max(0, Math.round(t.p - sum.p));
  const fLeft = Math.max(0, Math.round(t.fiberMin - sum.fiber));
  const slides: Slide[] = [
    { photo: 'steak', pos: '50% 45%', title: 'Proteină la fiecare masă', sub: free ? 'Cam 30 g de fiecare dată: carne, pește, ouă, lactate sau zer.' : pLeft ? `Mai ai ${pLeft} g de proteine până la țintă.` : 'Ai atins proteina de azi.', attr: `data-add="${addTo}"`, cta: 'Adaugă' },
    { photo: 'plate', pos: '50% 62%', title: 'Farfuria care te ține sătul', sub: free ? 'Legume întâi, la fiecare masă.' : fLeft ? `Legume întâi: îți mai lipsesc ${fLeft} g de fibre.` : 'Fibrele de azi sunt atinse.', attr: 'data-az="next"', cta: 'Ce mănânc' },
    { photo: 'prep', pos: '50% 70%', title: 'Mâine, gata de azi', sub: 'Planul alimentar îți face mesele și lista de cumpărături.', attr: 'data-tab="mese"', cta: 'Plan' },
    { photo: 'berries', pos: '50% 40%', title: 'Gustarea cu proteine', sub: 'Iaurt grecesc și fructe de pădure, ușor de notat.', attr: `data-add="${addTo}"`, cta: 'Notează' },
    { photo: 'flame', pos: '50% 40%', title: 'Gătește cu ce ai', sub: 'Rețete din Cookbook, cu macronutrienții calculați.', attr: 'data-tab="cook"', cta: 'Rețete' },
    { photo: 'burger', pos: '50% 50%', title: 'Masa în oraș se notează', sub: 'Întreagă, fără vină: contează totalul săptămânii.', attr: `data-add="${addTo}"`, cta: 'Notează' },
  ];
  return `<section class="em-car" aria-label="Sfaturi pentru azi">
    <div class="em-track" data-em-track>${slides.map((x, i) => `<button class="em-slide" ${x.attr} style="--i:${i}">
      <img src="${photo(x.photo)}" alt="" loading="${i ? 'lazy' : 'eager'}" decoding="async" style="object-position:${x.pos ?? '50% 50%'}">
      <span class="em-sv"></span><span class="em-st"><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></span><em>${esc(x.cta)}</em></button>`).join('')}</div>
    <div class="em-pg" aria-hidden="true">${slides.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
  </section>`;
}

let carTimer = 0;
let parBound = false;

/** After a render: the carousel turns by itself and follows a swipe, the photos drift with the scroll, the screen's
 *  blocks come in one after another when the tab is opened. */
export function emBind(root: HTMLElement, fresh: boolean) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const main = root.querySelector<HTMLElement>('main');
  if (main && fresh && !calm) {
    [...main.children].slice(0, 14).forEach((el, i) => { if (el instanceof HTMLElement) el.style.setProperty('--em-i', String(i)); });
    main.classList.add('em-fresh');
  }
  clearInterval(carTimer);
  const track = root.querySelector<HTMLElement>('[data-em-track]');
  if (track) {
    const dots = [...root.querySelectorAll<HTMLElement>('.em-pg i')];
    const slides = [...track.querySelectorAll<HTMLElement>('.em-slide')];
    const at = () => Math.round(track.scrollLeft / Math.max(1, (slides[1]?.offsetLeft ?? 1) - (slides[0]?.offsetLeft ?? 0)));
    const mark = () => { const i = Math.min(slides.length - 1, Math.max(0, at())); dots.forEach((d, j) => d.classList.toggle('on', j === i)); slides.forEach((s, j) => s.classList.toggle('on', j === i)); };
    mark();
    track.addEventListener('scroll', () => requestAnimationFrame(mark), { passive: true });
    let held = 0;
    track.addEventListener('pointerdown', () => { held = Date.now(); }, { passive: true });
    if (!calm) {
      carTimer = window.setInterval(() => {
        if (!track.isConnected) { clearInterval(carTimer); return; }
        if (document.hidden || Date.now() - held < 7000) return;
        const next = (at() + 1) % slides.length;
        track.scrollTo({ left: slides[next]!.offsetLeft - slides[0]!.offsetLeft, behavior: 'smooth' });
      }, 4800);
    }
  }
  if (!parBound && !calm) {
    parBound = true;
    let ticking = false;
    addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const y = scrollY;
        document.querySelectorAll<HTMLElement>('.em-ph img').forEach((img) => { img.style.translate = `0 ${Math.min(120, y * 0.32).toFixed(1)}px`; });
        document.querySelectorAll<HTMLElement>('.em-glow').forEach((g) => { g.style.opacity = String(Math.max(0.35, 1 - y / 500)); });
      });
    }, { passive: true });
  }
}

/** The click hooks of this layer. */
export function emAction(el: HTMLElement): boolean {
  if (el.dataset['em'] === 'eye') { emEye(); ctx.render(); return true; }
  return false;
}
