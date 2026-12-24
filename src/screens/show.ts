/* The moments (2026-11-16, the user: "adaugă tot"): the perfect day, the weighing as a reveal, a medal every 5 kg with
   a poster, the body's transformation, and a title card when the diet enters a new chapter (deficit, diet break,
   maintenance, reverse). The liquid of Acasă rises behind them. Decoration over facts the app already has; with
   reduced motion they simply appear. Nothing here changes a number of the plan. */
import { afterRender, ctx, esc, n0, n1 } from '../app.ts';
import { haptic, still } from './motion.ts';
import { isBreakWeek, type DayTarget } from '../logic/calc.ts';
import { addDays } from '../logic/review.ts';
import { dayMeals, totals } from '../logic/store.ts';
import { runOf } from '../logic/habits.ts';
import { onTarget } from '../logic/target.ts';
import { trendAlpha, weightTrend } from '../logic/trend.ts';
import { glassBind, glassFrom, glassHtml } from './glass.ts';
import { photo } from './hero.ts';
import { orb, sect } from './parts.ts';
import { savePoster, type PosterData } from './poster.ts';
import { dayFuel } from './state.ts';

const kg1 = (v: number) => n1(v).replace(/,0$/, '');

function store(key: string): string { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } }
function keep(key: string, v: string) { try { localStorage.setItem(key, v); } catch { /* storage blocked */ } }

/* ---------- three notes for a medal, made on the spot ---------- */

let ac: AudioContext | null = null;
/** Must run inside the tap (iOS opens audio only there). */
export function audioOn() {
  try { ac ??= new AudioContext(); void ac.resume(); } catch { ac = null; }
}
function chime() {
  if (!ac) return;
  const to = ac;
  [784, 988, 1319].forEach((hz, i) => {
    const o = to.createOscillator(), g = to.createGain(), at = to.currentTime + i * 0.12;
    o.type = 'triangle';
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.18, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    o.connect(g).connect(to.destination);
    o.start(at);
    o.stop(at + 1);
  });
}

/* ---------- the overlay every moment stands on ---------- */

/** Fills the screen until a tap, Escape or its time is up. `level`: how high the liquid behind it rises. */
function moment(o: { cls: string; html: string; ms: number; level?: number; from?: number; done?: () => void }): HTMLElement {
  const el = document.createElement('div');
  el.className = `mo ${o.cls}`;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.tabIndex = -1;
  el.innerHTML = `${o.level == null ? '' : glassHtml('moment', o.level)}${o.html}<p class="mo-tap" data-dry>Atinge ca să închizi</p>`;
  document.body.append(el);
  const back = document.activeElement;
  el.focus({ preventScroll: true });
  afterRender(el, true);
  if (o.level != null) { glassFrom('moment', o.from ?? 0); glassBind(el, true); }
  const close = () => {
    if (el.classList.contains('out')) return;
    el.classList.add('out');
    clearTimeout(timer);
    removeEventListener('keydown', key);
    if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
    window.setTimeout(() => el.remove(), 420);
    o.done?.();
  };
  const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape' || ev.key === 'Enter') close(); };
  const timer = window.setTimeout(close, o.ms);
  addEventListener('keydown', key);
  el.addEventListener('click', (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest('button') : null;
    if (!b) close(); else clearTimeout(timer);
  });
  return el;
}

export function ceremony(o: { kicker: string; title: string; word: string; mark: string; poster?: PosterData; ms?: number }) {
  const el = moment({
    cls: 'cel', ms: o.ms ?? (o.poster ? 12000 : 5200), level: 0.52, done: () => dispatchEvent(new Event('bn:gold')),
    html: `<div class="mo-c"><div class="mo-m" aria-hidden="true">${o.mark}</div><p data-dry>${esc(o.kicker)}</p><h2 data-dry>${esc(o.title)}</h2><p data-dry>${esc(o.word)}</p>${o.poster ? '<button class="ghost">Salvează posterul</button>' : ''}</div>`,
  });
  const poster = o.poster, b = el.querySelector('button');
  if (poster && b) b.addEventListener('click', () => {
    b.disabled = true;
    b.textContent = 'Pregătesc posterul…';
    void savePoster(poster).finally(() => { b.disabled = false; b.textContent = 'Salvează posterul'; });
  });
  chime();
  haptic('success');
}

/* ---------- the perfect day ---------- */

/** On target by the ranges of the Muscle Ladder (logic/target.ts); without counting, the day the user ticked. */
export function isPerfect(d: string): boolean {
  const s = ctx.get();
  return s.track === 'none' ? s.habits[d]?.ok === true : onTarget(totals(dayMeals(s, d)), dayFuel(d));
}

/** Perfect days in a row, up to today (today counts only once it is perfect). */
export function perfectStreak(): number {
  return runOf(ctx.today(), isPerfect);
}

/** The empty plate: everything the day asked for was eaten. */
const PLATE = `<svg viewBox="0 0 120 120" class="mo-plate"><circle cx="60" cy="60" r="56" fill="#e6dbd0"/><circle cx="60" cy="60" r="43" fill="#f3ebe3" stroke="#d8cabe"/><path d="m42 61 12.5 12.5L80 46" pathLength="1"/></svg>`;

/** Called with the day's numbers on each render of Azi: the first time today becomes perfect, the stamp. */
export function perfectCheck(d: string, sum: { kcal: number; p: number }, t: DayTarget) {
  if (d !== ctx.today() || ctx.get().track === 'none' || !isPerfect(d) || store('bn:perfect') === d) return;
  keep('bn:perfect', d);
  window.setTimeout(() => {
    const n = perfectStreak();
    ceremony({ kicker: n > 1 ? `${n} zile perfecte la rând` : 'Ziua e închisă', title: 'Macro perfect', word: `${n0(sum.kcal)} din ${n0(t.kcal)} kcal, proteinele atinse. Exact cum cere planul.`, mark: PLATE });
  }, 700);
}

/* ---------- the trophies: every 5 kg off the start ---------- */

/** Where the kilos are counted from: the first weighing in the app. */
export function startKg(): number | null {
  const s = ctx.get();
  const first = Object.keys(s.weights).sort()[0];
  return first ? s.weights[first] ?? null : null;
}
export const trendNow = () => {
  const s = ctx.get();
  return s.plan ? weightTrend(s.weights, trendAlpha(s.plan.phase)).at(-1)?.trend ?? null : null;
};
/** Kilos off the start, by the trend (the scale's water does not hand out trophies). */
export function lostKg(): number {
  const a = startKg(), b = trendNow();
  return a != null && b != null ? Math.max(0, a - b) : 0;
}

const medal = (k: number, f: number, won: boolean) => orb(`md-${k}`, won ? 1 : f, false, `<b>−${k}</b>`);

/** The medals won and the next one filling up, up to the goal; they close the chapter of the road. */
export function trophyShelf(): string {
  const s = ctx.get();
  const start = startKg();
  if (start == null) return '';
  const lost = lostKg();
  const toGoal = s.goal ? Math.max(5, start - s.goal.kg) : 30;
  const n = Math.min(10, Math.max(1, Math.ceil(toGoal / 5)));
  const won = Math.min(n, Math.floor(lost / 5));
  return `<section class="medals" aria-label="Trofee: ${won} din ${n}"><p class="hint"><b>Trofee, ${won} din ${n}.</b> Unul la fiecare 5 kg, iar tu ai slăbit ${kg1(lost)} kg de la prima cântărire.</p>
    <ol>${Array.from({ length: n }, (_, i) => {
      const k = (i + 1) * 5, on = i < won, next = i === won;
      const inner = `${medal(k, next ? (lost - won * 5) / 5 : 0, on)}<span>${on ? 'Câștigat' : next ? `mai ai ${kg1(Math.max(0, k - lost))} kg` : `la ${kg1(start - k)} kg`}</span>`;
      return on ? `<li class="won"><button data-md="${k}">${inner}</button></li>` : `<li class="${next ? 'next' : ''}">${inner}</li>`;
    }).join('')}</ol></section>`;
}

/** The day the trend passed the trophy: one won long ago keeps its own numbers. */
function trophyDay(k: number): { date: string; kg: number; days: number } {
  const s = ctx.get(), start = startKg() ?? 0, today = ctx.today();
  const points = s.plan ? weightTrend(s.weights, trendAlpha(s.plan.phase)) : [];
  const hit = points.find((p) => start - p.trend >= k), date = hit?.date ?? today, first = points[0]?.date ?? date;
  return { date, kg: hit?.trend ?? trendNow() ?? start, days: Math.max(1, Math.round((Date.parse(date) - Date.parse(first)) / 864e5)) };
}

function trophyPoster(k: number): PosterData {
  const at = trophyDay(k);
  return {
    big: `−${k}`, unit: 'kg', word: 'de la prima cântărire',
    facts: [['La început', `${kg1(startKg() ?? 0)} kg`], ['La trofeu', `${kg1(at.kg)} kg`], ['Timp', at.days === 1 ? 'o zi' : `${at.days} ${at.days % 100 > 0 && at.days % 100 < 20 ? 'zile' : 'de zile'}`]],
    date: new Date(`${at.date}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' }),
  };
}

/** A medal already won, tapped: the same moment again, with its picture to keep. */
export function showAction(el: HTMLElement): boolean {
  const k = Number(el.dataset['md']);
  if (!k) return false;
  audioOn();
  ceremony({ kicker: 'Trofeu', title: `−${k} kg`, word: `Câștigat pe ${new Date(`${trophyDay(k).date}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' })}.`, mark: medal(k, 1, true), poster: trophyPoster(k) });
  return true;
}

/** After a weighing: a ceremony for each trophy the trend has just passed. The first run only records them. */
export function trophyCheck(delay: number) {
  const won = Math.floor(lostKg() / 5);
  const had = store('bn:trophies');
  keep('bn:trophies', String(won));
  if (had === '' || won <= Number(had)) return;
  const k = won * 5;
  window.setTimeout(() => ceremony({ kicker: 'Trofeu nou', title: `−${k} kg`, word: `${k} kilograme jos de la prima cântărire. Următorul la −${k + 5} kg.`, mark: medal(k, 1, true), poster: trophyPoster(k) }), delay);
}

/** Records the trophies already won, so updating the app does not hand them out again. */
export function trophyInit() { if (store('bn:trophies') === '' && startKg() != null) keep('bn:trophies', String(Math.floor(lostKg() / 5))); }

/* ---------- the weighing as a reveal ---------- */

/** After "Salvează" on the weighing: the number runs from the last trend to today's weighing and lands, then what it
 *  means. The liquid behind it is the way still left. `after` runs as it goes, with the screen under it. */
export function weighReveal(kg: number, beforeTrend: number | null, after: () => void) {
  const s = ctx.get();
  if (!s.plan) { after(); return; }
  const start = startKg();
  const points = weightTrend(s.weights, trendAlpha(s.plan.phase));
  const now = points.at(-1)?.trend ?? kg;
  const weekAgo = points.filter((p) => p.date <= addDays(ctx.today(), -7)).at(-1)?.trend ?? null;
  const week = weekAgo != null ? now - weekAgo : beforeTrend != null ? now - beforeTrend : null;
  const lost = start != null ? Math.max(0, start - now) : 0;
  const goal = s.goal?.kg ?? (start ?? kg) - 10;
  const way = (v: number) => Math.max(0.06, Math.min(0.9, ((v - goal) / Math.max(1, (start ?? kg) - goal)) * 0.8 + 0.08));
  const el = moment({
    cls: 'weigh', ms: 3600, level: way(now), from: way(beforeTrend ?? now), done: () => { after(); dispatchEvent(new Event('bn:weigh')); },
    html: `<div class="mo-c"><p data-dry>Cântărirea de azi</p><b class="weigh-n"><span>${n1(kg)}</span><small>kg</small></b><div class="weigh-l" data-dry>
      ${lost > 0.05 ? `<h2>−${kg1(lost)} kg de la start</h2>` : ''}
      ${week != null ? `<p>${week < -0.05 ? `Cu ${kg1(Math.abs(week))} kg mai jos în ultima săptămână.` : Math.abs(week) < 0.05 ? 'Stabil față de săptămâna trecută.' : `+${kg1(week)} kg pe tendință: apa și sarea mișcă cântarul, contează media.`}</p>` : ''}
      <p>Tendința e la ${kg1(now)} kg.</p></div></div>`,
  });
  haptic('success');
  const n = el.querySelector('.weigh-n span');
  if (still() || !n) return;
  const from = beforeTrend ?? kg, t0 = performance.now();
  const run = (t: number) => {
    const k = Math.min(1, (t - t0) / 900), e = 1 - (1 - k) ** 3;
    n.textContent = n1(from + (kg - from) * e);
    if (k < 1) requestAnimationFrame(run);
  };
  requestAnimationFrame(run);
}

/* ---------- the body's transformation (Corp) ---------- */

/** A front silhouette: the shoulders stay, the belly, the waist and the limbs slim as `b` (1 at the start, 0 at the
 *  goal) falls. */
function figure(b: number, cls: string): string {
  const sh = 27, chest = 22 + 6 * b, waist = 13 + 15 * b, hip = 17 + 10 * b, arm = 5 + 3 * b, leg = 7.5 + 4 * b;
  const torso = `M${50 - sh} 42 Q50 34 ${50 + sh} 42 Q${50 + chest + 2} 60 ${50 + waist} 84 Q${50 + hip + 3} 100 ${50 + hip} 112 L${50 - hip} 112 Q${50 - hip - 3} 100 ${50 - waist} 84 Q${50 - chest - 2} 60 ${50 - sh} 42 Z`;
  const armL = `M${50 - sh} 44 q${-arm - 2} 22 ${-arm + 1} 58`, armR = `M${50 + sh} 44 q${arm + 2} 22 ${arm - 1} 58`;
  const legX = Math.max(leg / 2 + 1, hip - leg / 2 - 1);
  return `<svg viewBox="0 0 100 184" class="fig ${cls}" aria-hidden="true">
    <circle cx="50" cy="20" r="11"/><path d="M45 30h10v8H45z"/><path d="${torso}"/>
    <path class="limb" d="${armL}" stroke-width="${(arm * 2).toFixed(1)}"/><path class="limb" d="${armR}" stroke-width="${(arm * 2).toFixed(1)}"/>
    <path class="limb" d="M${50 - legX} 110 L${50 - legX - 1} 176" stroke-width="${(leg * 2).toFixed(1)}"/><path class="limb" d="M${50 + legX} 110 L${50 + legX + 1} 176" stroke-width="${(leg * 2).toFixed(1)}"/>
  </svg>`;
}

export function transformCard(): string {
  const s = ctx.get();
  const start = startKg(), now = trendNow();
  if (start == null || now == null) return '';
  const goal = s.goal?.kg ?? Math.min(start - 10, now - 5);
  const span = Math.max(1, start - goal);
  const b = Math.max(0, Math.min(1, (now - goal) / span));
  // the monthly averages of the weighings
  const months = new Map<string, number[]>();
  for (const [d, v] of Object.entries(s.weights).sort()) months.set(d.slice(0, 7), [...(months.get(d.slice(0, 7)) ?? []), v]);
  const avg = [...months.entries()].slice(-8).map(([m, v]) => ({ m, kg: v.reduce((a, x) => a + x, 0) / v.length }));
  const name = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase());
  return `<section class="trans">${sect('Transformarea', `${n0((1 - b) * 100)}% din drum`)}
    <div class="figs">
      <div>${figure(1, 'was')}<b>${kg1(start)}</b><span>Start</span></div>
      <div>${figure(b, 'is')}<b>${kg1(now)}</b><span>Acum</span></div>
      <div>${figure(0, 'goal')}<b>${kg1(goal)}</b><span>Ținta</span></div>
    </div>
    <p class="hint">Silueta urmează tendința greutății, nu cântarul unei singure dimineți.</p>
    ${avg.length > 1 ? `<details class="sub"><summary>Media fiecărei luni</summary>${avg.map((x) => `<div class="line"><span>${name(x.m)}</span><b>${kg1(x.kg)} kg</b></div>`).reverse().join('')}</details>` : ''}
  </section>`;
}

/* ---------- the diet's chapters ---------- */

const CHAPTER: Record<string, [string, string]> = {
  cut: ['Deficit', 'Slăbești: caloriile sub menținere, proteinele sus, cântarul în fiecare dimineață.'],
  break: ['Pauză de dietă', 'O săptămână la menținere: refaci energia și hormonii, apoi deficitul continuă mai ușor.'],
  maintain: ['Menținere', 'Ții greutatea câștigată: aceleași obiceiuri, calorii la nivelul consumului.'],
  recomp: ['Recompoziție', 'Calorii la menținere, proteine sus: greutatea stă, mușchii cresc și grăsimea scade.'],
  lean: ['Masă curată', 'Un surplus mic, de 5–10%: greutatea urcă încet, cu 0,5–1% pe lună.'],
  bulk: ['Masă standard', 'Un surplus de 10–20%: greutatea urcă cu 1–1,5% pe lună, cu puțină grăsime pe lângă mușchi.'],
};

/** The user's own photos, one for each chapter. */
const CHAPTER_PHOTO: Record<string, string> = { cut: 'steak', break: 'berries', maintain: 'plate', recomp: 'prep', lean: 'bowl', bulk: 'burger' };

/** Once per chapter: when the diet's phase changes, or a diet break starts or ends, a title card. */
let waiting = false;
export function chapterCheck() {
  // while the opening plays, the card waits for it to go
  if (document.getElementById('splash')) { if (!waiting) { waiting = true; window.setTimeout(() => { waiting = false; chapterCheck(); }, 800); } return; }
  const s = ctx.get();
  if (!s.plan) return;
  const today = ctx.today();
  const k = s.plan.phase === 'cut' && isBreakWeek(s.plan, today) ? 'break' : s.plan.gain ?? s.plan.phase;
  const key = `${s.plan.startDate}:${k}`;
  if (store('bn:chapter') === key) return;
  keep('bn:chapter', key);
  const [title, what] = CHAPTER[k] ?? ['', ''];
  if (!title) return;
  moment({ cls: 'chap', ms: 7000, html: `<img src="${photo(CHAPTER_PHOTO[k] ?? 'flatlay')}" alt=""><div class="mo-c"><p>Capitol nou</p><h2>${esc(title)}</h2><p>${esc(what)}</p></div>` });
}
