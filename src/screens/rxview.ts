/* A peptide the user adds (2026-12-22, the user: "în peptide adaugă să pot adăuga eu peptida și să îmi setez UI și
   să se creeze ceva ca un sub-tab cu animații foarte mișto, cum e la semaglutidă sau CJC și Ipamorelin"). Each one
   gets its own screen in its own colour: the countdown to the next dose on the user's rhythm, the four weeks as a
   calendar, the sites in rotation, the doses as bars, how the mornings felt with the resting pulse, the weight since
   the start, and the history. The dose, the unit and the rhythm are what the user typed: the app proposes,
   calculates and raises nothing. */
import { ctx, de, esc, parseNum, signed } from '../app.ts';
import { addDays } from '../logic/review.ts';
import { pepValid, RX_SITES, rxDueIn, rxNextSite, rxSince, type Rx } from '../logic/rx.ts';
import { doseCal, dueLine, dueRing, siteMap, tint } from './pepviz.ts';
import { photoHero } from './hero.ts';
import { ic, type IconName } from './icons.ts';
import { back, colBars, shortDate } from './parts.ts';
import { lineChart } from './chart.ts';
import { slideThumbs } from './motion.ts';

export const PEP_COLORS: Array<[string, string]> = [['#ff3b5c', 'Rubin'], ['#ff8a3d', 'Chihlimbar'], ['#b06bff', 'Ametist'], ['#3da9ff', 'Safir'], ['#ff5fa8', 'Roz']];
export const PEP_UNITS: Rx['unit'][] = ['UI', 'mg', 'µg', 'ml'];
/** What a morning can bring; the index is stored. */
export const PEP_FX = ['Greață', 'Vărsături', 'Fără poftă', 'Somn prost', 'Puls crescut', 'Roșeață la injectare', 'Amețeală', 'Dureri de cap', 'Oboseală', 'Constipație'];

let openId = '';
/** Which peptide the sub-tab shows. */
export function rxOpen(id: string) { openId = id; }
const num = (v: number) => String(v).replace('.', ',');
export const rhythm = (every?: number) => (!every ? 'fără ritm setat' : every === 1 ? 'zilnic' : `la ${every} ${de(every)}zile`);
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const current = (): Rx | undefined => (ctx.get().rx ?? []).find((r) => r.id === openId);

/** The next dose: its ring, when it is and what it is, and the button that notes it. */
function next(r: Rx, today: string): string {
  const due = rxDueIn(r, today);
  const what = [`${num(r.amount)} ${r.unit}`, rhythm(r.every), r.at ? `la ${r.at}` : ''].filter(Boolean).join(', ');
  return `<section class="card"><div class="due-h">${dueRing(`rv-${r.id}`, r.on ? due : null, r.every ?? 1, { color: r.color, large: true })}<div><h2>${!r.on ? 'Pe pauză' : due == null ? 'Fără ritm setat' : due < 0 ? dueLine(due) : due === 0 ? 'Doza de azi' : `Doza următoare: ${dueLine(due).toLowerCase()}`}</h2><p>${esc(cap(what))}.${r.how ? ` ${esc(cap(r.how))}.` : ''}</p></div></div>
    ${r.on ? `<button class="${due != null && due > 0 ? 'ghost' : 'primary'} wide" data-rx="dose" data-v="${r.id}">Am făcut-o acum</button>` : ''}</section>`;
}

/** Four weeks ending this week: a filled day for each dose, a dot for a morning with effects. */
function calendar(r: Rx, today: string): string {
  const dow = (new Date(`${today}T12:00:00`).getDay() + 6) % 7;
  const start = addDays(today, -(21 + dow));
  const doses = new Set(r.log.map((x) => x.date));
  const weeks = Array.from({ length: 4 }, (_, w) => Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, w * 7 + i);
    return { label: String(Number(d.slice(8))), cls: [doses.has(d) ? 'on' : '', d === today ? 'now' : '', d > today ? 'fut' : '', r.checks?.[d]?.fx.length ? 'fx' : ''].filter(Boolean).join(' ') };
  }));
  const n = r.log.filter((x) => x.date >= start && x.date <= today).length;
  return `<section class="card"><h2>Ultimele 4 săptămâni</h2>${doseCal(weeks, { name: `${n} ${n === 1 ? 'doză' : 'doze'} în ultimele 4 săptămâni`, color: r.color })}
    <p class="key" style="${tint(r.color)}"><span><i class="k-on"></i>${n} ${n === 1 ? 'doză' : 'doze'}</span><span><i class="k-fx"></i>efecte notate</span><span><i class="k-now"></i>azi</span></p></section>`;
}

/** The last doses as bars, each as high as the amount noted; only once they differ, or there is nothing to compare. */
function doseBars(r: Rx): string {
  const last = r.log.slice(-7);
  if (last.length < 2 || last.every((x) => x.amount === last[0]?.amount)) return '';
  return `<section class="card"><h2>Dozele notate</h2><p class="hint">Ultimele ${last.length}, în ${esc(r.unit)}.</p>
    ${colBars(`rb-${r.id}`, last.map((x) => ({ label: `${x.date.slice(8)}.${x.date.slice(5, 7)}`, v: x.amount, text: num(x.amount) })), { max: Math.max(...last.map((x) => x.amount)) * 1.2, name: 'Dozele notate' })}</section>`;
}

/** The mornings of the last two weeks: the effects with how often they came, and the resting pulse when typed. */
function mornings(r: Rx, today: string): string {
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const seen = new Map<number, number>();
  for (const d of days) for (const k of r.checks?.[d]?.fx ?? []) seen.set(k, (seen.get(k) ?? 0) + 1);
  const pulse = days.flatMap((d) => { const hr = r.checks?.[d]?.hr; return hr ? [{ d, v: hr }] : []; });
  const noted = days.filter((d) => r.checks?.[d]).length;
  const t = r.checks?.[today];
  return `<section class="card"><h2>Cum te simți</h2>
    <p>${t ? (t.fx.length ? `Azi: ${t.fx.map((k) => esc((PEP_FX[k] ?? '').toLowerCase())).join(', ')}.` : 'Azi, nimic neobișnuit.') : 'Notează dimineața ce observi și pulsul în repaus.'}</p>
    ${[...seen].sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="line"><span>${esc(PEP_FX[k] ?? '')}</span><b>${n === 1 ? 'o dimineață' : `${n} dimineți`}</b></div>`).join('')}
    ${noted ? `<p class="hint">Din ${noted} ${noted === 1 ? 'dimineață notată' : 'dimineți notate'} în ultimele 14 zile.</p>` : ''}
    ${pulse.length > 1 ? `<h3>Pulsul în repaus</h3>${lineChart({ key: `hr-${r.id}`, name: 'Pulsul în repaus', unit: 'bătăi', dec: 0, span: 12, points: pulse, marks: pulse.length < 9 })}` : ''}
    <button class="ghost wide" data-rxv="feel">${t ? 'Schimbă ce ai notat azi' : 'Notează dimineața de azi'}</button></section>`;
}

/** The weight on the day it started and now, with the line between. */
function weightSince(r: Rx): string {
  const s = ctx.get();
  const pts = Object.entries(s.weights).filter(([d]) => d >= addDays(r.start, -3)).sort(([a], [b]) => a.localeCompare(b)).map(([d, v]) => ({ d, v }));
  const first = pts[0], last = pts.at(-1);
  if (!first || !last || pts.length < 2) return '';
  const delta = last.v - first.v;
  return `<section class="card"><p class="big"><b>${signed(delta)}</b>kg din ${shortDate(r.start)}</p>
    ${lineChart({ key: `kg-${r.id}`, name: 'Greutatea', unit: 'kg', points: pts })}</section>`;
}

function history(r: Rx): string {
  if (!r.log.length) return '';
  return `<details class="card"><summary><b>Istoric</b><small>${r.log.length}</small></summary>${[...r.log].reverse().slice(0, 30).map((x) => `<div class="line"><span>${shortDate(x.date)}, ${esc(x.time)}<small>${esc((RX_SITES[x.site] ?? '').toLowerCase())}</small></span><b>${num(x.amount)} ${esc(r.unit)}</b><button class="xs" data-rx="ddel" data-v="${r.id}" data-d="${x.id}" aria-label="Șterge doza din ${shortDate(x.date)}">${ic('close')}</button></div>`).join('')}</details>`;
}

export function rxvHtml(): string {
  const r = current();
  if (!r) { openId = ''; return `${back('Peptide', 'data-tab="pept"')}<p class="hint pad">Peptida nu mai e aici.</p>`; }
  const today = ctx.today();
  const since = rxSince(r, today);
  const act = (icon: IconName, label: string, attr: string) => `<button ${attr}><span>${ic(icon)}</span>${label}</button>`;
  return `${back('Peptide', 'data-tab="pept"')}
    ${photoHero({ photo: 'kit', pos: '50% 38%', kicker: `Din ${shortDate(r.start)}`, title: r.name, big: { v: r.amount, dec: !Number.isInteger(r.amount), unit: r.unit, key: `rv-${r.id}` }, facts: [[rhythm(r.every), 'ritm'], [String(r.log.length), r.log.length === 1 ? 'doză notată' : 'doze notate'], ...(since == null ? [] : [[since === 0 ? 'azi' : since === 1 ? 'ieri' : `acum ${since} ${de(since)}zile`, 'ultima'] satisfies [string, string]])] })}
    ${next(r, today)}
    <div class="hm-acts">${act('spark', 'Cum mă simt', 'data-rxv="feel"')}${act('edit', 'Schimbă', 'data-rxv="edit"')}${act(r.on ? 'pause' : 'play', r.on ? 'Pauză' : 'Repornesc', `data-rx="toggle" data-v="${r.id}"`)}${act('bin', 'Șterge', `data-rx="del" data-v="${r.id}"`)}</div>
    ${calendar(r, today)}
    <section class="card"><h2>Locurile, pe rând</h2>${siteMap(RX_SITES, rxNextSite(r), r.log.map((x) => x.site), RX_SITES.length, r.color)}</section>
    ${doseBars(r)}
    ${mornings(r, today)}
    ${weightSince(r)}
    ${history(r)}
    <section class="card"><h2>Oprește și mergi la medic dacă apar</h2>
      <ul class="flags"><li>Durere puternică de burtă care nu trece, cu sau fără vărsături</li><li>Puls în repaus mult peste obișnuitul tău, palpitații, amețeală la ridicare</li><li>Umflătură, căldură sau puroi la locul injecției, febră</li><li>Erupție pe tot corpul, umflarea feței sau greutate la respirat: suni la 112</li></ul>
      <p class="hint">Doza, unitatea și ritmul le scrii tu. Aplicația nu propune, nu calculează și nu crește doze. Ce nu are aprobare și vine de pe piața gri nu are conținutul garantat.</p></section>`;
}

/** The form to add a peptide or change one: name, dose and unit, rhythm, hour, colour. */
export function pepForm(r: Rx | null): string {
  const unit = r?.unit ?? 'UI';
  const every = r?.every ?? null;
  const col = r?.color ?? PEP_COLORS[0]?.[0] ?? '';
  const seg = (attr: string, list: [string, string][], cur: string) => `<div class="seg" role="radiogroup">${list.map(([v, l]) => `<button type="button" role="radio" ${attr}="${v}" aria-checked="${v === cur}" class="${v === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  return `<h2>${r ? `Schimbă ${esc(r.name)}` : 'Adaugă o peptidă'}</h2>
    <p class="hint">Scrii tu doza și ritmul. Aplicația le notează și numără, fără să propună sau să calculeze ceva.</p>
    <label class="field">Numele<input id="pp-name" value="${esc(r?.name ?? '')}" placeholder="cum scrie pe ea" maxlength="40" autocomplete="off"></label>
    <label class="field">Doza ta<input id="pp-amt" type="text" inputmode="decimal" value="${r ? num(r.amount) : ''}" placeholder="o scrii tu" autocomplete="off"></label>
    ${seg('data-ppu', PEP_UNITS.map((u) => [u, u]), unit)}
    <p class="field">Cât de des</p>
    ${seg('data-ppe', [1, 2, 3, 7, 14].map((d) => [String(d), d === 1 ? 'Zilnic' : `${d} zile`]), String(every ?? ''))}
    <div class="grid2"><label class="field">Sau la câte zile<input id="pp-every" type="text" inputmode="numeric" value="${every ?? ''}" autocomplete="off"></label>
      <label class="field">Ora<input id="pp-at" type="time" value="${esc(r?.at ?? '')}"></label></div>
    <label class="field">Notă<input id="pp-how" value="${esc(r?.how ?? '')}" placeholder="opțional" maxlength="60" autocomplete="off"></label>
    <p class="field">Culoarea ei</p><div class="tints">${PEP_COLORS.map(([c, n]) => `<button type="button" data-ppc="${c}" aria-label="${n}" aria-pressed="${c === col}" class="${c === col ? 'on' : ''}" style="${tint(c)}"><i class="tint"></i><small>${n}</small></button>`).join('')}</div>
    <button class="primary wide" data-rxv="save" data-v="${r?.id ?? ''}">${r ? 'Salvează' : 'Creează ecranul peptidei'}</button>`;
}

function feelSheet(r: Rx): string {
  const t = r.checks?.[ctx.today()];
  return `<h2>Cum te simți azi</h2><p class="hint">${esc(r.name)}. Atinge ce ai observat.</p>
    <div class="chips">${PEP_FX.map((x, i) => `<button type="button" data-ppfx="${i}" class="${t?.fx.includes(i) ? 'on' : ''}" aria-pressed="${!!t?.fx.includes(i)}">${esc(x)}</button>`).join('')}</div>
    <label class="field">Pulsul în repaus, dimineața<input id="pp-hr" type="text" inputmode="numeric" value="${t?.hr ?? ''}" placeholder="bătăi pe minut"></label>
    <button class="primary wide" data-rxv="feelsave">Salvează</button>`;
}

const pick = (attr: string) => document.querySelector<HTMLElement>(`#sheet [${attr}].on`)?.getAttribute(attr) ?? '';

export function rxvAction(el: HTMLElement): boolean {
  const d = el.dataset;
  for (const [k, group] of [['ppu', 'data-ppu'], ['ppe', 'data-ppe'], ['ppc', 'data-ppc']] as const) {
    if (d[k] == null) continue;
    el.parentElement?.querySelectorAll<HTMLElement>(`[${group}]`).forEach((b) => { const on = b === el; b.classList.toggle('on', on); b.setAttribute(b.getAttribute('role') === 'radio' ? 'aria-checked' : 'aria-pressed', String(on)); });
    if (k === 'ppe') { const box = document.querySelector<HTMLInputElement>('#pp-every'); if (box) box.value = d[k] ?? ''; }
    slideThumbs(document.getElementById('sheet') ?? document, false);
    return true;
  }
  if (d['ppfx'] != null) { const on = !el.classList.contains('on'); el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)); return true; }
  const a = d['rxv'];
  if (!a) return false;
  const s = ctx.get();
  s.rx ??= [];
  if (a === 'new') { ctx.open(pepForm(null), 'Adaugă o peptidă'); return true; }
  const r = current();
  if (a === 'edit' && r) { ctx.open(pepForm(r), `Schimbă ${r.name}`); return true; }
  if (a === 'feel' && r) { ctx.open(feelSheet(r), 'Cum te simți azi'); return true; }
  if (a === 'feelsave' && r) {
    const fx = [...document.querySelectorAll<HTMLElement>('#sheet [data-ppfx].on')].map((b) => Number(b.dataset['ppfx']));
    const typed = (document.querySelector<HTMLInputElement>('#pp-hr')?.value ?? '').trim(), hr = parseNum(typed);
    if (typed && !(hr >= 30 && hr <= 220)) { ctx.toast('Verifică pulsul: între 30 și 220 de bătăi pe minut.'); return true; }
    r.checks ??= {};
    const { hr: _old, ...rest } = r.checks[ctx.today()] ?? { fx };
    r.checks[ctx.today()] = { ...rest, fx, ...(typed ? { hr: Math.round(hr) } : {}) };
    ctx.commit(); ctx.close(); ctx.render();
    ctx.toast(fx.length ? `Notat: ${fx.length} ${fx.length === 1 ? 'efect' : 'efecte'}.` : 'Notat: o dimineață fără efecte.');
    return true;
  }
  if (a === 'save') {
    const val = (id: string) => document.querySelector<HTMLInputElement>(id)?.value ?? '';
    const unitPicked = pick('data-ppu');
    const unit = PEP_UNITS.find((u) => u === unitPicked) ?? 'UI';
    const x = { name: val('#pp-name').trim(), amount: parseNum(val('#pp-amt')), every: Math.round(parseNum(val('#pp-every'))), unit, at: val('#pp-at'), how: val('#pp-how').trim(), color: pick('data-ppc') || (PEP_COLORS[0]?.[0] ?? '') };
    const bad = pepValid(x);
    if (bad) { ctx.toast(bad); return true; }
    const was = s.rx.find((y) => y.id === d['v']);
    if (was) Object.assign(was, x);
    else {
      const id = `rx${Date.now().toString(36)}`;
      s.rx.push({ id, ...x, doctor: '', start: ctx.today(), on: true, log: [] });
      openId = id;
    }
    ctx.commit(); ctx.close();
    ctx.fresh = true;
    ctx.go('rxv');
    scrollTo(0, 0);
    ctx.toast(was ? `${x.name}: salvat.` : `${x.name} are acum ecranul lui.`);
    return true;
  }
  return false;
}

/** A peptide of the user's own, as a row on Peptide; `row` draws it like the others there. */
export function pepRow(r: Rx, row: (attr: string, art: string, name: string, what: string, next: string) => string): string {
  const due = r.on ? rxDueIn(r, ctx.today()) : null;
  return row(`data-tab="rxv" data-rxo="${r.id}"`, dueRing(r.id, due, r.every ?? 1, { color: r.color }), r.name, `${num(r.amount)} ${r.unit}, ${rhythm(r.every)}${r.at ? `, la ${r.at}` : ''}`, r.on ? dueLine(due) : 'Pe pauză');
}
