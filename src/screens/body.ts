/* Rapoarte: how far along the road, the scale, the body and the weekly check-in, each as a view of its own under one
   switch (2026-12-16, the user: "mai bine aranjată, mai multe animații, organizată mai bine"). The weight itself stands
   in the photo on top (heroes.ts), so the views start with what the photo does not say. */
import { photosBind, photosCard } from './photos.ts';
import { transformCard } from './show.ts';
import { ctx, n0, n1, nb, parseAmount, parseNum, signed } from '../app.ts';
import { addDays, finishedWeeks, mondayOf, type CheckIn, type ScoreKey } from '../logic/review.ts';
import { trendAlpha, trendChange, weightTrend, type TrendPoint } from '../logic/trend.ts';
import { fatMass, type Measure } from '../logic/wellness.ts';
import { stopWeeks } from '../logic/goal.ts';
import { sect, shortDate } from './parts.ts';
import { goalCard } from './extra.ts';
import { training } from './state.ts';
import { planAuto, weeklyCard } from './weekly.ts';
import { openWeigh } from './weigh.ts';
import { measureAction, measureChart, winsCard } from './wins.ts';
import { habitNotes, METHODS, waistRisk } from '../logic/evidence.ts';
import { weeklyPct } from '../logic/calc.ts';
import { weeklyChange } from '../logic/scenario.ts';
import { bookCard } from './book.ts';
import { absCard, burnCard, lifted, scenarioCard } from './reports.ts';
import { lineChart } from './chart.ts';

const FIELDS: ['hips' | 'chest' | 'arm' | 'thigh' | 'bf', string][] = [['hips', 'Șolduri, cm'], ['chest', 'Piept, cm'], ['arm', 'Braț, cm'], ['thigh', 'Coapsă, cm'], ['bf', 'Grăsime, %']];
const FEEL: [ScoreKey, string][] = [['energy', 'Energie'], ['strength', 'Forță'], ['hunger', 'Foame (10 = deloc)'], ['mood', 'Dispoziție'], ['stress', 'Stres (10 = deloc)'], ['sleep', 'Somn']];
/** How much of the plan was kept: the score that is saved, its words and how high its bar stands. */
const FOLLOW: [number, string, number][] = [[5, 'Puțin', 0.2], [7, 'Pe jumătate', 0.45], [8, 'Majoritar', 0.7], [9, 'Aproape tot', 0.88], [10, 'Tot', 1]];
const RANGES: [number, string][] = [[28, '4 săptămâni'], [84, '12 săptămâni'], [182, '6 luni']];

let range = 84;

type View = 'sum' | 'kg' | 'body' | 'ci';
const VIEWS: [View, string][] = [['sum', 'Rezumat'], ['kg', 'Greutate'], ['body', 'Corp'], ['ci', 'Check-in']];
let view: View = 'sum';
const isView = (v: string | undefined): v is View => VIEWS.some(([k]) => k === v);
/** The view the tab opens on, for the links that lead here from another screen. */
export function bodyView(v: View): void { view = v; }

/** A check-in describes the last days: from Monday to Wednesday it still belongs to the week that just ended. */
export const checkinWeek = (today: string) => mondayOf(addDays(today, -3));

const line = (label: string, value: string) => `<div class="line"><span>${label}</span><b>${value}</b></div>`;

/** The goal's road as a function of the date, for the chart: from the day it was set to the deadline, then the goal. */
function roadFn(): ((d: string) => number | null) | undefined {
  const s = ctx.get();
  const g = s.goal;
  if (!g?.by || !g.line || s.plan?.phase !== 'cut') return undefined;
  const from = g.line;
  const end = addDays(g.by, -stopWeeks(g) * 7);
  const total = (Date.parse(end) - Date.parse(from.date)) / 864e5;
  if (!(total > 0) || from.kg <= g.kg) return undefined;
  return (d: string) => (d < from.date ? null : from.kg * Math.pow(g.kg / from.kg, Math.min(1, (Date.parse(d) - Date.parse(from.date)) / 864e5 / total)));
}

function weighCard(points: TrendPoint[]) {
  const s = ctx.get();
  const today = ctx.today();
  const change = trendChange(points);
  const end = points.at(-1);
  const mine = s.weights[today];
  const shown = points.filter((p) => p.date >= addDays(today, -range));
  const first = shown[0];
  // with a goal date the dashed line is the road to it (goal.ts milestones), else the plan's rate from the first point
  const rate = s.plan ? weeklyPct(s.plan) : 0;
  const road = roadFn() ?? (rate && first ? (d: string) => first.trend * (1 + rate / 100) ** ((Date.parse(d) - Date.parse(first.date)) / (7 * 864e5)) : undefined);
  const roadSeen = !!road && shown.filter((p) => road(p.date) != null).length > 1;
  const chart = lineChart({ key: 'kg', name: 'Greutatea', unit: 'kg', points: shown.map((p) => ({ d: p.date, v: p.trend, raw: p.kg })), ...(road ? { ref: { text: 'Drumul,', at: road } } : {}) });
  return `<section class="card">
    ${end ? `<p class="big"><b data-count="rp-trend" data-fmt="1" data-from="${(first ?? end).trend.toFixed(1)}" data-to="${end.trend.toFixed(1)}">${n1(end.trend)}</b>kg, tendința</p><p class="hint">${change == null ? 'Tendința netezește apa și sarea de la o zi la alta.' : `${signed(change)} kg în 7 zile. Tendința netezește apa și sarea de la o zi la alta.`}</p>` : '<h2>Greutatea</h2>'}
    <div class="seg">${RANGES.map(([v, l]) => `<button data-range="${v}" class="${range === v ? 'on' : ''}" aria-pressed="${range === v}">${l}</button>`).join('')}</div>
    ${chart ? `${chart}<p class="key"><span><i class="k-l"></i>Tendința</span><span><i class="k-d"></i>Cântăriri</span>${roadSeen ? '<span><i class="k-r"></i>Drumul spre țintă</span>' : ''}</p>` : '<p class="hint">Graficul apare după câteva cântăriri.</p>'}
    <button class="${mine == null ? 'primary' : 'ghost'} wide" data-weigh>${mine == null ? 'Notează greutatea de azi' : `Azi ${nb(n1(mine), 'kg')}, schimbă`}</button>
    <p class="hint">Dimineața, după baie, pe același cântar.</p></section>`;
}

/** The week's sleep from the nights noted in the training app, so nobody types it twice; null under three nights. */
function nightsOf(week: string): number | null {
  const { sleep } = training();
  const hours = Array.from({ length: 7 }, (_, i) => sleep[addDays(week, i)] ?? 0).filter((h) => h > 0);
  return hours.length >= 3 ? hours.reduce((a, b) => a + b, 0) / hours.length : null;
}

function checkinCard() {
  const s = ctx.get();
  const week = checkinWeek(ctx.today());
  const c = s.checkins[week] ?? {};
  const nights = c.sleepH == null ? nightsOf(week) : null, sleepH = c.sleepH ?? nights;
  const feel = lifted() == null ? FEEL : FEEL.filter(([k]) => k !== 'strength');
  return `<section class="card"><h2>Săptămâna din ${shortDate(week)}</h2><p class="hint">Totul e opțional, ce lași gol nu contează.</p><form id="ci">
    <fieldset class="follow"><legend>Cât din plan ai respectat?</legend><div>${FOLLOW.map(([v, l, f]) => `<label><input type="radio" name="adherence" value="${v}" ${c.adherence === v ? 'checked' : ''}><i class="bar5" style="--h:${f}"></i><span>${l}</span></label>`).join('')}</div></fieldset>
    <div class="grid2"><label class="field">Talie, cm<input name="waist" type="text" inputmode="decimal" value="${c.waist != null ? n1(c.waist) : ''}" autocomplete="off"></label>
    <label class="field">Șolduri, cm<input name="hips" type="text" inputmode="decimal" value="${c.hips != null ? n1(c.hips) : ''}" autocomplete="off"></label></div>
    <p class="hint">Talia la nivelul buricului, șoldurile în punctul cel mai lat. Măsoară de 3 ori și scrie media.</p>
    <div class="grid2"><label class="field">Somn, ore pe noapte<input name="sleepH" type="text" inputmode="decimal" value="${sleepH != null ? n1(sleepH) : ''}" autocomplete="off"></label>
    <label class="field">Pași pe zi<input name="steps" type="text" inputmode="numeric" value="${c.steps ?? ''}" autocomplete="off"></label></div>
    <p class="hint">${nights == null ? 'Media săptămânii, din telefon sau ceas.' : 'Somnul e media nopților notate în aplicația de antrenament, iar pașii îi iei din telefon sau ceas.'} Ținte: 7–9 ore de somn și 8.000–10.000 de pași.</p>
    ${s.profile?.sex === 'f' ? `<label class="check"><input type="checkbox" name="period" ${c.period ? 'checked' : ''}><span>Am avut menstruația săptămâna asta</span></label>` : ''}
    <details class="sub"><summary>Cum te-ai simțit<small>de la 1 la 10</small></summary>${feel.map(([k, l]) => `<label class="range"><span>${l}</span><input type="range" name="${k}" min="1" max="10" value="${c[k] ?? 5}" ${c[k] != null ? 'data-touched' : ''}><output>${c[k] ?? '–'}</output></label>`).join('')}${feel === FEEL ? '' : '<p class="hint">Forța nu o mai notezi: vine din antrenamentele din RUNG.</p>'}</details>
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
  // from 0.40 to 0.70, with the half of the height as the mark to stay under
  const at = (v: number) => `${(Math.max(0, Math.min(1, (v - 0.4) / 0.3)) * 100).toFixed(1)}%`;
  return `<section class="card"><h2>Talia față de înălțime</h2>
    <p class="big"><b>${r.whtr.toFixed(2).replace('.', ',')}</b>din înălțime, la ${nb(n1(waist), 'cm')}</p>
    <div class="scale" role="img" aria-label="Raportul e ${r.whtr.toFixed(2).replace('.', ',')}, ținta e sub 0,5"><i class="ok" style="left:0;width:${at(0.5)}"></i><i class="at" style="left:${at(r.whtr)}"></i><small style="left:${at(0.5)}">0,50</small></div>
    <p>${r.text}</p></section>`;
}

/** The week's sleep and steps, read as advice next to the weekly decision. */
function habitCard() {
  const notes = habitNotes(ctx.get().checkins[checkinWeek(ctx.today())]);
  return notes.length ? `<section class="card"><h2>Somn și mișcare</h2>${notes.map((t) => `<p>${t}</p>`).join('')}</section>` : '';
}

function methodsCard() {
  return `<details class="card"><summary><b>Cum măsori corect</b></summary><ul class="notes">${METHODS.map((m) => `<li><h3>${m.name}</h3><p>${m.use}</p><p class="hint">Precizie: ${m.error.charAt(0).toLowerCase()}${m.error.slice(1)}.</p></li>`).join('')}</ul>
    <p class="hint">Nu amesteca locurile de măsurat și nu judeca după o singură zi.</p></details>`;
}

/** What each finished week changed, hanging from zero: a bar down is weight lost. The averages are in the fold. */
function weeksCard() {
  const s = ctx.get();
  const weeks = finishedWeeks(s.weights, ctx.today()).slice(-8);
  const steps = weeks.flatMap((w, i) => { const prev = weeks[i - 1]; return prev ? [{ start: w.start, avg: w.avg, diff: w.avg - prev.avg }] : []; });
  if (steps.length < 2) return '';
  const down = Math.max(0.1, ...steps.map((x) => -x.diff)), up = Math.max(0, ...steps.map((x) => x.diff));
  const zero = (up / (up + down)) * 100;
  const rate = weeklyChange(weeks);
  return `<section class="card"><h2>De la o săptămână la alta</h2><p class="hint">Cât s-a schimbat media fiecărei săptămâni încheiate, în kg.</p>
    <figure class="dl chart-box" role="img" aria-label="Schimbarea mediei, pe săptămâni: ${steps.map((x) => `${shortDate(x.start)} ${signed(x.diff)} kg`).join(', ')}">
      <div class="dl-p${up > 0.05 ? ' both' : ''}"><i class="zero" style="top:${zero.toFixed(1)}%"></i>${steps.map((x, i) => {
        const h = (Math.abs(x.diff) / (up + down)) * 100;
        const style = x.diff > 0 ? `bottom:${(100 - zero).toFixed(1)}%` : `top:${zero.toFixed(1)}%`;
        return `<div><u class="${x.diff > 0 ? 'up' : ''}" style="${style};height:${Math.max(1, h).toFixed(1)}%" data-bar="dl-${i}" data-axis="y" data-to="1"></u><b style="${x.diff > 0 ? `bottom:${(100 - zero + h).toFixed(1)}%` : `top:${(zero + h).toFixed(1)}%`}">${signed(x.diff)}</b></div>`;
      }).join('')}</div><div class="cols-x">${steps.map((x) => `<small>${shortDate(x.start)}</small>`).join('')}</div></figure>
    ${rate == null ? '' : line('Media pe săptămână', `${signed(rate, 2)}% din greutate`)}
    <details class="sub"><summary>Media fiecărei săptămâni</summary>${[...weeks].reverse().map((w) => line(`Din ${shortDate(w.start)}`, nb(n1(w.avg), 'kg'))).join('')}</details></section>`;
}

/** The overview: how far along the road to the goal, this week, the pace of the last four weeks, what is left. */
function overviewCard(points: TrendPoint[]) {
  const s = ctx.get();
  const end = points.at(-1), begin = points[0];
  if (!end || !begin) return `<section class="card"><h2>Drumul tău începe cu un număr</h2><p>După prima cântărire apar aici ritmul, drumul până la țintă și recordurile.</p><button class="primary wide" data-weigh>Notează greutatea de azi</button></section>`;
  const goal = s.goal?.kg ?? null;
  const start = s.goal?.from ?? begin.trend;
  const pct = goal != null && start > goal ? Math.max(0, Math.min(1, (start - end.trend) / (start - goal))) : null;
  const old = points.filter((p) => p.date <= addDays(end.date, -28)).at(-1);
  const pace = old ? (end.trend - old.trend) / ((Date.parse(end.date) - Date.parse(old.date)) / (7 * 864e5)) : null;
  const top = pct != null && goal != null
    ? `<p class="big"><b data-count="rp-pct" data-to="${Math.round(pct * 100)}">${n0(pct * 100)}</b>% din drumul până la ${nb(n1(goal), 'kg')}</p>
      <div class="way"><i class="track"><u data-bar="rp-way" data-to="${pct.toFixed(3)}"></u></i><p><span>${n1(start)} kg</span><b>${n1(end.trend)} kg acum</b><span>${n1(goal)} kg</span></p></div>`
    : `<p class="big"><b>${signed(end.trend - begin.trend)}</b>kg de la start</p><p class="hint">Cu o țintă pusă la Greutate vezi aici și cât mai e de mers.</p>`;
  return `<section class="card">${top}
    ${pace == null ? '' : line('Media pe săptămână', `${signed(pace, 2)} kg`)}
    ${goal != null && end.trend > goal ? line('Până la țintă', `${n1(end.trend - goal)} kg`) : ''}</section>`;
}

function measuresCard(points: TrendPoint[]) {
  const s = ctx.get();
  const all = [...s.measures].sort((a, b) => a.date.localeCompare(b.date)), mine = all.find((m) => m.date === ctx.today());
  /** The newest value of one measure: each is taken on its own days. */
  const last = (k: (typeof FIELDS)[number][0]) => all.filter((m) => m[k] != null).at(-1)?.[k];
  const now = points.at(-1), bf = last('bf');
  const est = now && bf != null ? fatMass(now.trend, bf) : null;
  return `${sect('Circumferințe')}<section class="measures">${measureChart()}</section>
  <details class="card"><summary><b>Notează măsurătorile</b></summary>
    ${est && bf != null ? `<p class="hint">Estimare, nu măsurătoare: ${nb(n1(est.fat), 'kg')} grăsime și ${nb(n1(est.lean), 'kg')} masă slabă, din grăsimea de ${n1(bf)}% notată.</p>` : ''}
    <form id="mf2"><div class="grid2">${FIELDS.map(([k, l]) => { const v = mine?.[k], old = last(k); return `<label class="field">${l}<input name="${k}" type="text" inputmode="decimal" value="${v != null ? n1(v) : ''}"${old != null ? ` placeholder="ultima, ${n1(old)}"` : ''} autocomplete="off"></label>`; }).join('')}</div>
    <p class="hint">Scrii doar ce ai măsurat azi. Grăsimea de aici e pentru grafic; planul o ia din ghidul din Planul meu.</p>
    <button class="primary wide">Salvează măsurătorile</button></form></details>`;
}

function viewHtml(points: TrendPoint[]) {
  if (view === 'kg') return `${weighCard(points)}${weeksCard()}${goalCard()}${burnCard()}${bookCard(14, 6, 'Cum îți afli menținerea reală', 'corp')}`;
  if (view === 'body') return `${transformCard()}${absCard()}${waistCard()}${measuresCard(points)}${methodsCard()}${photosCard()}`;
  if (view === 'ci') return `${checkinCard()}${weeklyCard()}${scenarioCard()}${habitCard()}${bookCard(3, 9, 'Forța, pozele și cântarul, citite împreună', 'corp')}`;
  return `${overviewCard(points)}${winsCard()}`;
}

export function bodyHtml() {
  const s = ctx.get();
  const points = weightTrend(s.weights, trendAlpha(s.plan?.phase ?? 'cut'));
  return `<nav class="seg" aria-label="Rapoarte">${VIEWS.map(([k, l]) => `<button data-rpv="${k}" class="${view === k ? 'on' : ''}" ${view === k ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>
  ${viewHtml(points)}`;
}

export function bodyAction(el: HTMLElement): boolean {
  const d = el.dataset;
  if (d['weigh'] != null) { openWeigh(); return true; }
  if (d['range']) { range = Number(d['range']); ctx.render(); return true; }
  if (isView(d['rpv'])) { if (d['rpv'] !== view) { view = d['rpv']; ctx.render(); } return true; }
  return measureAction(el);
}

export function bodyBind() {
  const s = ctx.get();
  const week = checkinWeek(ctx.today());
  const ci = document.querySelector<HTMLFormElement>('#ci');
  ci?.addEventListener('input', (ev) => {
    const t = ev.target;
    if (!(t instanceof HTMLInputElement) || t.type !== 'range') return;
    t.dataset['touched'] = '';
    const out = t.nextElementSibling;
    if (out) out.textContent = t.value;
  });
  ci?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const d = new FormData(ci);
    const c: CheckIn = { ...s.checkins[week] };
    const adherence = parseNum(d.get('adherence')), waist = parseNum(d.get('waist')), hips = parseNum(d.get('hips'));
    const typed = (v: number) => !Number.isNaN(v), girth = (v: number) => v >= 40 && v <= 250;
    if ((typed(waist) && !girth(waist)) || (typed(hips) && !girth(hips))) { ctx.toast('Verifică talia și șoldurile: se scriu în centimetri.'); return; }
    if (adherence > 0) c.adherence = adherence;
    if (waist > 0) c.waist = waist; else delete c.waist;
    if (hips > 0) c.hips = hips; else delete c.hips;
    const sleepH = parseNum(d.get('sleepH')), steps = Math.round(parseAmount(d.get('steps')));
    if (sleepH > 0 && sleepH < 16) c.sleepH = sleepH; else delete c.sleepH;
    if (steps > 0 && steps < 100000) c.steps = steps; else delete c.steps;
    if (d.get('period') === 'on') c.period = true; else delete c.period;
    for (const [k] of FEEL) { const el = ci.elements.namedItem(k); if (el instanceof HTMLInputElement && el.dataset['touched'] != null) c[k] = Number(el.value); }
    s.checkins[week] = c;
    ctx.commit();
    // the check-in can be what turns a stall into a decision, or a cut into a wait
    if (!planAuto('data')) { ctx.render(); ctx.toast('Check-in salvat.'); }
  });
  const form = document.querySelector<HTMLFormElement>('#mf2');
  form?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const d = new FormData(form);
    const today = ctx.today();
    // what was measured earlier today and is not in this form stays
    const m: Measure = { ...s.measures.find((x) => x.date === today), date: today };
    for (const [k, label] of FIELDS) {
      const text = String(d.get(k) ?? '').trim(), v = parseNum(text), [lo, hi] = k === 'bf' ? [3, 70] : [10, 250];
      if (!text) { delete m[k]; continue; }
      if (!(v >= lo && v <= hi)) { ctx.toast(`Verifică numărul de la „${label}”.`); return; }
      m[k] = v;
    }
    if (!FIELDS.some(([k]) => m[k] != null)) { ctx.toast('Scrie cel puțin o măsură.'); return; }
    s.measures = [...s.measures.filter((x) => x.date !== today), m];
    s.checkins[week] = { ...s.checkins[week], ...(m.hips != null ? { hips: m.hips } : {}), ...(m.bf != null ? { bf: m.bf } : {}) };
    ctx.commit(); ctx.render(); ctx.toast('Măsurători salvate.');
  });
  photosBind();
}
