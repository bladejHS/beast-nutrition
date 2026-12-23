/* Corp: the scale, the weekly decision, the check-in and the measurements. */
import { photosBind, photosCard } from './photos.ts';
import { audioOn, transformCard, trendNow, trophyCheck, trophyInit, weighReveal } from './show.ts';
import { ctx, n1, nb, parseNum } from '../app.ts';
import { addDays, finishedWeeks, mondayOf, type CheckIn, type ScoreKey } from '../logic/review.ts';
import { chartRange, trendAlpha, trendChange, weightTrend, type TrendPoint } from '../logic/trend.ts';
import { fatMass, type Measure } from '../logic/wellness.ts';
import { stopWeeks } from '../logic/goal.ts';
import { banner, shortDate } from './parts.ts';
import { latestKg } from './state.ts';
import { goalCard } from './extra.ts';
import { planAuto, weeklyCard } from './weekly.ts';
import { pmHero, pmIn, pmSect, ribbonArt, summit } from './premium.ts';
import { measureAction, measureChart, winsCard } from './wins.ts';
import { habitNotes, METHODS, waistRisk } from '../logic/evidence.ts';
import { weeklyPct } from '../logic/calc.ts';
import { weeklyChange } from '../logic/scenario.ts';
import { bookCard } from './book.ts';
import { absCard, burnCard, scenarioCard } from './reports.ts';

const FIELDS: [keyof Measure, string][] = [['hips', 'Șolduri, cm'], ['chest', 'Piept, cm'], ['arm', 'Braț, cm'], ['thigh', 'Coapsă, cm'], ['bf', 'Grăsime, %']];
const FEEL: [ScoreKey, string][] = [['energy', 'Energie'], ['strength', 'Forță'], ['hunger', 'Foame (10 = deloc)'], ['mood', 'Dispoziție'], ['stress', 'Stres (10 = deloc)'], ['sleep', 'Somn']];
const FOLLOW: [number, string][] = [[10, 'Tot'], [9, 'Aproape tot'], [8, 'Majoritar'], [7, 'Pe jumătate'], [5, 'Puțin']];
const RANGES: [number, string][] = [[28, '4 săpt.'], [84, '12 săpt.'], [182, '6 luni']];

let range = 84;

/* 2026-12-16, the user: "pagina rapoarte ... mai bine aranjată, mai multe animații, organizată mai bine". One long
   scroll became four views under a sticky switch; a view plays its entrance only when it is opened, never when the
   same view re-renders after a save. */
type View = 'sum' | 'kg' | 'body' | 'ci';
const VIEWS: [View, string][] = [['sum', 'Rezumat'], ['kg', 'Greutate'], ['body', 'Corp'], ['ci', 'Check-in']];
let view: View = 'sum';
let fromIdx = 0;
let play = false;
let jump = false;
const isView = (v: string | undefined): v is View => VIEWS.some(([k]) => k === v);
const viewIdx = (v: View) => VIEWS.findIndex(([k]) => k === v);
/** The view the tab opens on, for the links that lead here from another screen. */
export function bodyView(v: View): void { view = v; }

/** A check-in describes the last days: from Monday to Wednesday it still belongs to the week that just ended. */
export const checkinWeek = (today: string) => mondayOf(addDays(today, -3));

/** `rate`: the plan's expected change per week in %, drawn as a dashed target from the first visible point (0 = hold). */
function trendChart(points: TrendPoint[], rate = 0, road?: (d: string) => number) {
  if (points.length < 2) return '<p class="hint pad">Graficul apare după câteva cântăriri.</p>';
  const W = 358, H = 168, L = 8, R = 56, T = 10, B = 22;
  const first = Date.parse(points[0]!.date), last = Date.parse(points.at(-1)!.date);
  const span = Math.max(1, last - first);
  const weeks = (d: string) => (Date.parse(d) - first) / (7 * 864e5);
  // with a goal date the dashed line is the road to it (goal.ts milestones), else the plan's rate from the first point
  const target = road ?? ((d: string) => points[0]!.trend * (1 + rate / 100) ** weeks(d));
  if (road) rate = rate || -1;
  const [lo, hi] = chartRange(points.flatMap((p) => [p.kg, p.trend]).concat(rate ? [target(points.at(-1)!.date)] : []));
  const x = (d: string) => L + ((Date.parse(d) - first) / span) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const end = points.at(-1)!;
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Greutatea, de la ${n1(points[0]!.trend)} la ${n1(end.trend)} kilograme">
    <line class="ax" x1="${L}" x2="${W - R}" y1="${H - B + 4}" y2="${H - B + 4}"/>
    ${points.map((p) => `<circle cx="${x(p.date).toFixed(1)}" cy="${y(p.kg).toFixed(1)}" r="2.2"/>`).join('')}
    ${rate ? `<polyline class="goal" pathLength="1" points="${points.map((p) => `${x(p.date).toFixed(1)},${y(target(p.date)).toFixed(1)}`).join(' ')}"/><text class="goal-t" x="${W - R - 6}" y="${(y(target(end.date)) - 6).toFixed(1)}" text-anchor="end">ținta ${n1(target(end.date))}</text>` : ''}
    <polyline pathLength="1" points="${points.map((p) => `${x(p.date).toFixed(1)},${y(p.trend).toFixed(1)}`).join(' ')}"/>
    <text class="end" x="${W - 1}" y="${(y(end.trend) + 5).toFixed(1)}" text-anchor="end">${n1(end.trend)}</text>
    <text x="${L}" y="${H - 4}">${shortDate(points[0]!.date)}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">${shortDate(end.date)}</text></svg>`;
}

function weighCard(points: TrendPoint[]) {
  const s = ctx.get();
  const today = ctx.today();
  const change = trendChange(points);
  const end = points.at(-1);
  const from = addDays(today, -range);
  return `<section class="card">
    ${end ? `<p class="big"><b>${n1(end.kg)}</b> kg, ${end.date === today ? 'azi' : `pe ${shortDate(end.date)}`}</p><p class="hint">Tendința: ${nb(n1(end.trend), 'kg')}.</p><p class="hint">${change == null ? 'Punctele sunt cântăririle, linia e tendința.' : `${change > 0 ? '+' : '−'}${nb(n1(Math.abs(change)), 'kg')} în 7 zile. Punctele sunt cântăririle, linia e tendința.`}</p>` : ''}
    <div class="seg small">${RANGES.map(([v, l]) => `<button data-range="${v}" class="${range === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${trendChart(points.filter((p) => p.date >= from), s.plan ? weeklyPct(s.plan) : 0, roadFn())}
    <button class="${s.weights[today] == null ? 'primary' : 'ghost'} wide" data-weigh>${s.weights[today] == null ? 'Notează greutatea de azi' : `Azi: ${nb(n1(s.weights[today]!), 'kg')}, schimbă`}</button>
    <p class="hint">Dimineața, după baie, pe același cântar.</p></section>`;
}

/** The goal's road as a function of the date, for the chart: flat before it starts, the goal after the deadline. */
function roadFn(): ((d: string) => number) | undefined {
  const s = ctx.get();
  const g = s.goal;
  if (!g?.by || !g.line || s.plan?.phase !== 'cut') return undefined;
  const line = g.line;
  const end = addDays(g.by, -stopWeeks(g) * 7);
  const total = (Date.parse(end) - Date.parse(line.date)) / 864e5;
  if (!(total > 0) || line.kg <= g.kg) return undefined;
  return (d: string) => line.kg * Math.pow(g.kg / line.kg, Math.max(0, Math.min(1, (Date.parse(d) - Date.parse(line.date)) / 864e5 / total)));
}

export function openWeigh() {
  const s = ctx.get();
  const today = ctx.today();
  ctx.open(`<h2>Cântărirea de azi</h2><p class="hint">Dimineața, după baie, pe același cântar.</p>
    <div class="amount"><button class="step" data-kg="-0.1" aria-label="Scade 100 de grame">−</button><label><span class="sr">Greutate în kilograme</span><input id="kg" type="text" inputmode="decimal" value="${n1(s.weights[today] ?? latestKg())}" autocomplete="off"></label><span class="unit">kg</span><button class="step" data-kg="0.1" aria-label="Crește cu 100 de grame">+</button></div>
    <button class="primary wide" id="kgsave">Salvează</button>`, 'Cântărirea de azi');
  const input = document.querySelector<HTMLInputElement>('#kg')!;
  document.querySelectorAll<HTMLButtonElement>('[data-kg]').forEach((b) => b.addEventListener('click', () => { input.value = n1(Math.round(((parseNum(input.value) || 0) + Number(b.dataset['kg'])) * 10) / 10); }));
  document.querySelector('#kgsave')!.addEventListener('click', () => {
    const kg = parseNum(input.value);
    if (!(kg > 30 && kg < 350)) { ctx.toast('Scrie greutatea în kilograme, de exemplu 82,5.'); return; }
    audioOn();
    const before = s.weights[today];
    const beforeProfile = s.profile!.weightKg;
    const beforeTrend = trendNow();
    trophyInit();
    s.weights[today] = kg;
    // 2026-11-28, the user: "nu actualizează cu noua greutate". The profile (Plan, the protein floor, water) follows
    // the scale too, not only the chart.
    s.profile!.weightKg = kg;
    ctx.close(); ctx.commit(); ctx.render();
    // the number lands like a result, then any trophy the trend has passed (show.ts)
    weighReveal(kg, beforeTrend);
    trophyCheck(matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 3500);
    ctx.toast(`Greutate salvată: ${n1(kg)} kg.`, () => { if (before == null) delete s.weights[today]; else s.weights[today] = before; s.profile!.weightKg = beforeProfile; ctx.commit(); ctx.render(); });
  });
}

function checkinCard() {
  const s = ctx.get();
  const week = checkinWeek(ctx.today());
  const c = s.checkins[week] ?? {};
  return `<section class="card"><h2>Check-in săptămânal</h2><p class="hint">Pentru săptămâna din ${shortDate(week)}. Totul e opțional, ce lași gol nu contează.</p><form id="ci">
    <fieldset class="pick5"><legend>Cât din plan ai respectat?</legend><div>${FOLLOW.map(([v, l]) => `<label><input type="radio" name="adherence" value="${v}" ${c.adherence === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>
    <div class="grid2"><label class="field">Talie, cm<input name="waist" type="text" inputmode="decimal" value="${c.waist != null ? n1(c.waist) : ''}" autocomplete="off"></label>
    <label class="field">Șolduri, cm<input name="hips" type="text" inputmode="decimal" value="${c.hips != null ? n1(c.hips) : ''}" autocomplete="off"></label></div>
    <p class="hint">Talia la nivelul buricului, șoldurile în punctul cel mai lat. Măsoară de 3 ori și scrie media.</p>
    <div class="grid2"><label class="field">Somn, ore pe noapte<input name="sleepH" type="text" inputmode="decimal" value="${c.sleepH != null ? n1(c.sleepH) : ''}" autocomplete="off"></label>
    <label class="field">Pași pe zi<input name="steps" type="text" inputmode="numeric" value="${c.steps ?? ''}" autocomplete="off"></label></div>
    <p class="hint">Media săptămânii, din telefon sau ceas. Ținte: 7–9 ore de somn și 8.000–10.000 de pași.</p>
    ${s.profile?.sex === 'f' ? `<label class="check"><input type="checkbox" name="period" ${c.period ? 'checked' : ''}> Am avut menstruația săptămâna asta</label>` : ''}
    <details class="sub"><summary>Cum te-ai simțit</summary>${FEEL.map(([k, l]) => `<label class="range"><span>${l}</span><input type="range" name="${k}" min="1" max="10" value="${c[k] ?? 5}" ${c[k] != null ? 'data-touched' : ''}><output>${c[k] ?? '–'}</output></label>`).join('')}</details>
    <button class="primary wide">Salvează check-in-ul</button></form></section>`;
}

/** The latest waist against the height: WHO/IDF cut-offs and the waist-to-height ratio. */
function waistCard() {
  const s = ctx.get();
  if (!s.profile) return '';
  let waist: number | undefined;
  for (const k of Object.keys(s.checkins).sort()) waist = s.checkins[k]?.waist ?? waist;
  if (waist == null) return '';
  const r = waistRisk(s.profile.sex, waist, s.profile.heightCm);
  if (!r) return '';
  return `<section class="card"><h2>Talia față de înălțime</h2>
    <div class="line"><span>Talia, ultima măsurare</span><b>${nb(n1(waist), 'cm')}</b></div>
    <div class="line"><span>Talie / înălțime</span><b>${r.whtr.toFixed(2).replace('.', ',')}</b></div>
    <p class="${r.level === 'ok' ? 'coach' : 'hint'}">${r.text}</p></section>`;
}

/** The week's sleep and steps, read as advice next to the weekly decision. */
function habitCard() {
  const notes = habitNotes(ctx.get().checkins[checkinWeek(ctx.today())]);
  return notes.length ? `<section class="card"><h2>Somn și mișcare</h2>${notes.map((t) => `<p>${t}</p>`).join('')}</section>` : '';
}

function methodsCard() {
  return `<details class="card"><summary><b>Cum măsori corect</b></summary>${METHODS.map((m) => `<div class="line"><span><b>${m.name}</b><small>${m.use}</small></span><em>${m.error}</em></div>`).join('')}
    <p class="hint">Nu amesteca locurile de măsurat și nu judeca după o singură zi.</p></details>`;
}

/** The weekly averages as bars: the height is the average, the label under it is the change from the week before. */
function weeksCard() {
  const s = ctx.get();
  const weeks = finishedWeeks(s.weights, ctx.today()).slice(-8);
  if (!weeks.length) return '';
  const avgs = weeks.map((w) => w.avg);
  const lo = Math.min(...avgs), hi = Math.max(...avgs), pad = Math.max(0.4, (hi - lo) * 0.25);
  const two = (x: number) => x.toLocaleString('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const rate = weeklyChange(weeks);
  const bars = weeks.map((w, i) => {
    const prev = weeks[i - 1];
    const diff = prev ? w.avg - prev.avg : null;
    const h = 0.18 + 0.82 * ((w.avg - (lo - pad)) / (hi - lo + 2 * pad));
    return `<span class="${diff != null && diff < 0 ? 'down' : diff != null && diff > 0 ? 'up' : ''}${i === weeks.length - 1 ? ' last' : ''}" style="--h:${h.toFixed(3)};--i:${i}"><em>${two(w.avg)}</em><i></i><small>${shortDate(w.start)}</small><u>${diff == null ? '–' : `${diff > 0 ? '+' : '−'}${two(Math.abs(diff))}`}</u></span>`;
  }).join('');
  return `<section class="card rp-weeks"><h2>Mediile pe săptămână</h2><p class="hint">Media fiecărei săptămâni încheiate; dedesubt, cât s-a schimbat față de săptămâna dinainte.</p><div class="rp-bars" style="--n:${weeks.length}">${bars}</div>${rate == null ? '' : `<div class="line"><span>Ritmul mediilor, ultimele ${Math.min(4, weeks.length)} săptămâni</span><b>${rate > 0 ? '+' : '−'}${Math.abs(rate).toLocaleString('ro-RO', { maximumFractionDigits: 2 })}% pe săptămână</b></div>`}</section>`;
}

/** A number that counts up when its view opens: data-rp holds the value, data-dec the decimals, data-pre a sign. */
const num = (v: number, dec = 1, pre = '') => `<b data-rp="${v.toFixed(dec)}" data-dec="${dec}" data-pre="${pre}">${pre}${v.toLocaleString('ro-RO', { minimumFractionDigits: dec, maximumFractionDigits: dec })}</b>`;

/** The overview: how far along the road to the goal, this week, the pace of the last four weeks, what is left. */
function overviewCard(points: TrendPoint[]) {
  const s = ctx.get();
  const end = points.at(-1);
  if (!end) return `<section class="card"><h2>Rezumat</h2><p class="hint">După prima cântărire apare aici drumul tău.</p><button class="primary wide" data-weigh>Notează greutatea de azi</button></section>`;
  const goal = s.goal?.kg ?? null;
  const start = s.goal?.from ?? points[0]!.trend;
  const pct = goal != null && start > goal ? Math.max(0, Math.min(1, (start - end.trend) / (start - goal))) : null;
  const week = trendChange(points);
  const back = points.filter((p) => p.date <= addDays(end.date, -28)).at(-1);
  const pace = back ? (end.trend - back.trend) / ((Date.parse(end.date) - Date.parse(back.date)) / (7 * 864e5)) : null;
  const left = goal != null ? Math.max(0, end.trend - goal) : null;
  const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '');
  const ring = `<div class="rp-ring" role="img" aria-label="${pct == null ? 'Fără țintă' : `${Math.round(pct * 100)}% din drum`}">
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="bg" cx="60" cy="60" r="50"/><circle class="fg" cx="60" cy="60" r="50" pathLength="100" style="--off:${pct == null ? 100 : (100 - pct * 100).toFixed(1)}"/></svg>
    <div><p>${pct == null ? '<b>–</b>' : `${num(pct * 100, 0)}<em>%</em>`}</p><small>${pct == null ? 'fără țintă' : 'din drum'}</small></div></div>`;
  const row = (label: string, value: string, unit: string, cls = '') => `<div class="rp-kv ${cls}"><span>${label}</span><p>${value}<em>${unit}</em></p></div>`;
  return `<section class="card rp-over">${ring}<div class="rp-kvs">
    ${row('Ultimele 7 zile', week == null ? '<b>–</b>' : num(Math.abs(week), 1, sign(week)), 'kg', week != null && week < 0 ? 'good' : '')}
    ${row('Ritm, 4 săptămâni', pace == null ? '<b>–</b>' : num(Math.abs(pace), 2, sign(pace)), 'kg/săpt.', pace != null && pace < 0 ? 'good' : '')}
    ${row(goal != null ? `Până la ${n1(goal)} kg` : 'Ținta', left == null ? '<b>–</b>' : num(left), left == null ? '' : 'kg')}
  </div></section>`;
}

/** The switch between the four views, with a light that slides from the view that was open. */
function viewTabs() {
  const i = viewIdx(view);
  return `<nav class="rp-tabs${play ? ' rp-play' : ''}" role="tablist" aria-label="Rapoarte" style="--n:${VIEWS.length};--x:${i};--from:${fromIdx}"><i class="rp-ind" aria-hidden="true"></i>${VIEWS.map(([k, l]) => `<button role="tab" aria-selected="${view === k}" data-rpv="${k}" class="${view === k ? 'on' : ''}">${l}</button>`).join('')}</nav>`;
}

function viewHtml(points: TrendPoint[]) {
  if (view === 'kg') return `${weighCard(points)}${weeksCard()}${goalCard()}${burnCard()}${bookCard(14, 6, 'Cum îți afli menținerea reală', 'corp')}`;
  if (view === 'body') return `${transformCard()}${absCard()}${waistCard()}${measuresCard(points)}${methodsCard()}${photosCard()}`;
  if (view === 'ci') return `${checkinCard()}${weeklyCard(false)}${scenarioCard()}${habitCard()}${bookCard(3, 9, 'Forța, pozele și cântarul, citite împreună', 'corp')}`;
  return `${overviewCard(points)}${pmSect('Realizări')}${winsCard()}`;
}

/** Counts the view's numbers up from zero, eased, in about 0.8 s. */
function countIn(root: ParentNode) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.querySelectorAll<HTMLElement>('[data-rp]').forEach((el, k) => {
    const to = Number(el.dataset['rp']), dec = Number(el.dataset['dec'] ?? 1), pre = el.dataset['pre'] ?? '';
    const fmt = (v: number) => `${pre}${v.toLocaleString('ro-RO', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
    const t0 = performance.now() + k * 70, dur = 800;
    el.textContent = fmt(0);
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - (1 - t) ** 3;
      el.textContent = fmt(to * e);
      if (t < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function measuresCard(points: TrendPoint[]) {
  const s = ctx.get();
  const last = [...s.measures].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  const est = points.length && last?.bf != null ? fatMass(points.at(-1)!.trend, last.bf) : null;
  return `<section class="card"><h2>Circumferințe</h2>${measureChart()}</section>
  <details class="card"><summary><b>Notează măsurătorile</b></summary>
    ${est ? `<p class="hint">Estimare, nu măsurătoare: ${nb(n1(est.fat), 'kg')} grăsime și ${nb(n1(est.lean), 'kg')} masă slabă, din grăsimea de ${n1(last!.bf!)}% notată.</p>` : ''}
    <form id="mf2"><div class="grid2">${FIELDS.map(([k, l]) => `<label class="field">${l}<input name="${k}" type="text" inputmode="decimal" value="${last?.[k] != null ? n1(last[k] as number) : ''}" autocomplete="off"></label>`).join('')}</div>
    <button class="primary wide">Salvează măsurătorile</button></form></details>`;
}

export function bodyHtml() {
  const s = ctx.get();
  const points = weightTrend(s.weights, trendAlpha(s.plan!.phase));
  const end = points.at(-1);
  const change = trendChange(points);
  const goal = s.goal?.kg ?? null;
  const start = points[0]?.trend ?? null;
  const gone = start != null && end ? start - end.trend : null;
  const left = goal != null && end ? end.trend - goal : null;
  const weeks = finishedWeeks(s.weights, ctx.today()).length;
  if (ctx.fresh) { play = true; fromIdx = viewIdx(view); }
  const stat = (v: string, label: string, i: number) => `<div style="--i:${i}">${v}<small>${label}</small></div>`;
  return `${banner('body', 'Rapoarte')}
  <div class="pm${pmIn()}">
  ${pmHero({ eyebrow: points.length > 1 ? `${points.length} cântăriri din ${shortDate(points[0]!.date)}` : 'Prima zi', title: end ? `${n1(end.kg)} kg` : 'Prima cântărire', sub: end ? `${end.date === ctx.today() ? 'Cântărirea de azi' : `Ultima cântărire, ${shortDate(end.date)}`}. Tendința: ${n1(end.trend)} kg${change == null ? '' : `, ${change > 0 ? '+' : '−'}${n1(Math.abs(change))} kg în 7 zile`}.` : 'Notează-ți greutatea și începe graficul.', art: points.length > 1 ? summit(points, goal) : ribbonArt(), tall: points.length > 1 })}
  <div class="pm-st rp-st">${stat(gone == null ? '<b>–</b>' : num(Math.abs(gone), 1, gone > 0 ? '−' : gone < 0 ? '+' : ''), 'kg de la start', 0)}${stat(left == null ? '<b>–</b>' : num(Math.max(0, left)), 'kg până la țintă', 1)}${stat(num(weeks, 0), weeks === 1 ? 'săptămână' : 'săptămâni', 2)}${stat(num(Object.keys(s.weights).length, 0), 'cântăriri', 3)}</div>
  ${viewTabs()}
  <div class="rp-panel${play ? ' rp-play' : ''}" role="tabpanel" style="--dx:${(Math.sign(viewIdx(view) - fromIdx) * 28).toFixed(0)}px">${viewHtml(points)}</div></div>`;
}

export function bodyAction(el: HTMLElement): boolean {
  const d = el.dataset;
  if (d['weigh'] != null) { openWeigh(); return true; }
  if (d['range']) { range = Number(d['range']); ctx.render(); return true; }
  if (isView(d['rpv'])) {
    if (d['rpv'] === view) return true;
    fromIdx = viewIdx(view); view = d['rpv']; play = true; jump = true;
    ctx.render();
    return true;
  }
  if (measureAction(el)) return true;
  return false;
}

export function bodyBind() {
  const s = ctx.get();
  if (play) {
    play = false;
    countIn(document);
    const above = document.querySelector<HTMLElement>('.rp-st');
    if (jump && above) {
      const top = above.getBoundingClientRect().bottom + scrollY;
      if (scrollY > top) scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    jump = false;
  }
  const week = checkinWeek(ctx.today());
  const ci = document.querySelector<HTMLFormElement>('#ci');
  ci?.addEventListener('input', (ev) => { const t = ev.target as HTMLInputElement; if (t.type === 'range') { t.dataset['touched'] = ''; t.nextElementSibling!.textContent = t.value; } });
  ci?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const d = new FormData(ci);
    const c: CheckIn = { ...s.checkins[week] };
    const adherence = parseNum(d.get('adherence')), waist = parseNum(d.get('waist')), hips = parseNum(d.get('hips'));
    if (adherence > 0) c.adherence = adherence;
    if (waist > 0) c.waist = waist; else delete c.waist;
    if (hips > 0) c.hips = hips; else delete c.hips;
    const sleepH = parseNum(d.get('sleepH')), steps = Math.round(parseNum(d.get('steps')));
    if (sleepH > 0 && sleepH < 16) c.sleepH = sleepH; else delete c.sleepH;
    if (steps > 0 && steps < 100000) c.steps = steps; else delete c.steps;
    if (d.get('period') === 'on') c.period = true; else delete c.period;
    for (const [k] of FEEL) { const el = ci.elements.namedItem(k) as HTMLInputElement; if (el.dataset['touched'] != null) c[k] = Number(el.value); }
    s.checkins[week] = c;
    ctx.commit();
    // the check-in can be what turns a stall into a decision, or a cut into a wait
    if (!planAuto(true)) { ctx.render(); ctx.toast('Check-in salvat.'); }
  });
  const form = document.querySelector<HTMLFormElement>('#mf2');
  form?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const d = new FormData(form);
    const today = ctx.today();
    const m: Measure = { date: today };
    for (const [k] of FIELDS) { const v = parseNum(d.get(k)); if (v > 0) (m as unknown as Record<string, number>)[k] = v; }
    s.measures = [...s.measures.filter((x) => x.date !== today), m];
    s.checkins[week] = { ...s.checkins[week], ...(m.hips != null ? { hips: m.hips } : {}), ...(m.bf != null ? { bf: m.bf } : {}) };
    ctx.commit(); ctx.render(); ctx.toast('Măsurători salvate.');
  });
  photosBind();
}
