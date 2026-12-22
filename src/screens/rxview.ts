/* A peptide the user adds (2026-12-22, the user: "în peptide adaugă să pot adăuga eu peptida și să îmi setez UI și
   să se creeze ceva ca un sub-tab cu animații foarte mișto, cum e la semaglutidă sau CJC și Ipamorelin"). Each one
   gets its own screen in its own colour: the countdown to the next dose on the user's rhythm, the four weeks as a
   calendar, the sites in rotation, the doses as bars, how the mornings felt with the resting pulse, the weight since
   the start, and the history. The dose, the unit and the rhythm are what the user typed: the app proposes,
   calculates and raises nothing. */
import { ctx, esc, n1, parseNum } from '../app.ts';
import { addDays } from '../logic/review.ts';
import { pepValid, RX_SITES, rxDueIn, rxNextSite, rxSince, type Rx } from '../logic/rx.ts';
import { siteMap } from './pepviz.ts';
import { emHero, EM } from './ember.ts';
import { back } from './parts.ts';

export const PEP_COLORS: Array<[string, string]> = [['#ff3b5c', 'Rubin'], ['#ff8a3d', 'Chihlimbar'], ['#b06bff', 'Ametist'], ['#3da9ff', 'Safir'], ['#ff5fa8', 'Roz']];
export const PEP_UNITS: Rx['unit'][] = ['UI', 'mg', 'µg', 'ml'];
/** What a morning can bring; the index is stored. */
export const PEP_FX = ['Greață', 'Vărsături', 'Fără poftă', 'Somn prost', 'Puls crescut', 'Roșeață la injectare', 'Amețeală', 'Dureri de cap', 'Oboseală', 'Constipație'];

let openId = '';
/** Which peptide the sub-tab shows. */
export function rxOpen(id: string) { openId = id; }
const num = (v: number) => String(v).replace('.', ',');
const rhythm = (every?: number) => (!every ? 'fără ritm setat' : every === 1 ? 'zilnic' : `la ${every} zile`);
const current = (): Rx | undefined => (ctx.get().rx ?? []).find((r) => r.id === openId);

/** The ring that counts down to the next dose, a dot orbiting it. */
function orbit(r: Rx, today: string): string {
  const due = rxDueIn(r, today);
  const every = r.every ?? 0;
  const f = due == null || !every ? 0 : Math.max(0, Math.min(1, 1 - due / every));
  const word = !r.on ? 'Pe pauză' : due == null ? 'Fără ritm' : due < 0 ? `Întârziată ${-due} ${due === -1 ? 'zi' : 'zile'}` : due === 0 ? 'Azi' : due === 1 ? 'Mâine' : `În ${due} zile`;
  const hot = r.on && due != null && due <= 0;
  return `<section class="rv-next${hot ? ' hot' : ''}">
    <div class="rv-orb" role="img" aria-label="Următoarea doză: ${esc(word)}">
      <svg viewBox="0 0 160 160"><circle class="trk" cx="80" cy="80" r="66"/><circle class="arc" data-ring="rv-${r.id}" data-to="${f.toFixed(3)}" cx="80" cy="80" r="66" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>
      <i class="rv-sat" aria-hidden="true"></i><i class="rv-pulse" aria-hidden="true"></i>
      <div><small>Următoarea</small><b>${esc(word)}</b>${r.at ? `<small>la ${esc(r.at)}</small>` : ''}</div>
    </div>
    <div class="rv-dose"><small>Doza ta</small><p><b>${num(r.amount)}</b><span>${esc(r.unit)}</span></p><small>${esc(rhythm(r.every))}${r.how ? ` · ${esc(r.how)}` : ''}</small></div>
    ${r.on ? `<button class="rv-go" data-rx="dose" data-v="${r.id}"><span>${EM.plus}</span>Am făcut-o acum</button>` : ''}
  </section>`;
}

/** Four weeks ending this week: a lit cell for each dose, a small mark for a morning check-in. */
function calendar(r: Rx, today: string): string {
  const dow = (new Date(`${today}T12:00:00`).getDay() + 6) % 7;
  const start = addDays(today, -(21 + dow));
  const doses = new Set(r.log.map((x) => x.date));
  const cells = Array.from({ length: 28 }, (_, i) => {
    const d = addDays(start, i);
    const fx = r.checks?.[d]?.fx.length ?? 0;
    const cls = [doses.has(d) ? 'on' : '', d === today ? 'now' : '', d > today ? 'fut' : '', fx ? 'fx' : ''].filter(Boolean).join(' ');
    return `<i class="${cls}" style="--i:${i}"><span>${Number(d.slice(8))}</span></i>`;
  }).join('');
  const n = r.log.filter((x) => x.date >= start && x.date <= today).length;
  return `<section class="card rv-cal"><div class="ch"><h2>Ultimele 4 săptămâni</h2><span class="hint">${n} ${n === 1 ? 'doză' : 'doze'}</span></div>
    <div class="rv-wd" aria-hidden="true">${['L', 'Ma', 'Mi', 'J', 'V', 'S', 'D'].map((x) => `<b>${x}</b>`).join('')}</div>
    <div class="rv-grid">${cells}</div>
    <p class="rv-key"><i class="on"></i>doză <i class="fx"></i>efecte notate <i class="now"></i>azi</p></section>`;
}

/** The last twelve doses as bars, each as high as the amount noted. */
function doseBars(r: Rx): string {
  const last = r.log.slice(-12);
  if (!last.length) return '';
  const hi = Math.max(...last.map((x) => x.amount)) || 1;
  return `<section class="card rv-bars"><div class="ch"><h2>Dozele notate</h2><span class="hint">${r.log.length} în total</span></div>
    <ol>${last.map((x, i) => `<li style="--h:${(0.18 + 0.82 * (x.amount / hi)).toFixed(3)};--i:${i}"><em>${num(x.amount)}</em><i></i><small>${x.date.slice(8)}.${x.date.slice(5, 7)}</small></li>`).join('')}</ol></section>`;
}

/** The mornings of the last two weeks: how many effects, and the resting pulse when typed. */
function mornings(r: Rx, today: string): string {
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const rows = days.map((d) => r.checks?.[d]);
  const hrs = rows.flatMap((c, i) => (c?.hr ? [{ i, v: c.hr }] : []));
  const lo = Math.min(...hrs.map((h) => h.v), 60) - 4, hi = Math.max(...hrs.map((h) => h.v), 80) + 4;
  const x = (i: number) => 6 + (i / 13) * 288, y = (v: number) => 70 - ((v - lo) / (hi - lo)) * 60;
  const line = hrs.length > 1 ? `<path class="rv-hr" pathLength="100" d="${hrs.map((h, k) => `${k ? 'L' : 'M'}${x(h.i).toFixed(1)} ${y(h.v).toFixed(1)}`).join(' ')}"/>${hrs.map((h) => `<circle cx="${x(h.i).toFixed(1)}" cy="${y(h.v).toFixed(1)}" r="3"/>`).join('')}` : '';
  const heat = rows.map((c, i) => `<i style="--n:${Math.min(4, c?.fx.length ?? 0)};--i:${i}" class="${c ? 'has' : ''}"></i>`).join('');
  const t = r.checks?.[today];
  const lastHr = hrs.at(-1)?.v;
  return `<section class="card rv-feel"><div class="ch"><h2>Cum te simți</h2>${lastHr ? `<span class="hint">puls în repaus ${lastHr}</span>` : ''}</div>
    <svg viewBox="0 0 300 76" aria-hidden="true">${line}</svg>
    <div class="rv-heat" aria-hidden="true">${heat}</div>
    <p class="hint">${t ? (t.fx.length ? `Azi: ${t.fx.map((k) => esc(PEP_FX[k] ?? '')).join(', ')}.` : 'Azi: nimic neobișnuit.') : 'Notează cum te simți dimineața: efectele și pulsul în repaus.'}</p>
    <button class="ghost wide" data-rxv="feel">${t ? 'Schimbă ce ai notat azi' : 'Notează dimineața de azi'}</button></section>`;
}

/** The weight on the day it started and now, with the line between. */
function weightSince(r: Rx): string {
  const s = ctx.get();
  const pts = Object.entries(s.weights).filter(([d]) => d >= addDays(r.start, -3)).sort(([a], [b]) => a.localeCompare(b));
  if (pts.length < 2) return '';
  const vs = pts.map(([, v]) => v);
  const lo = Math.min(...vs) - 0.3, hi = Math.max(...vs) + 0.3;
  const d = pts.map(([, v], i) => `${i ? 'L' : 'M'}${(4 + (i / (pts.length - 1)) * 292).toFixed(1)} ${(54 - ((v - lo) / (hi - lo)) * 48).toFixed(1)}`).join(' ');
  const delta = vs.at(-1)! - vs[0]!;
  return `<section class="card rv-kg"><div class="ch"><h2>Greutatea de la start</h2><b class="${delta <= 0 ? 'dn' : 'up'}">${delta > 0 ? '+' : delta < 0 ? '−' : ''}${n1(Math.abs(delta))} kg</b></div>
    <svg viewBox="0 0 300 60" aria-hidden="true"><path class="rv-kl" pathLength="100" d="${d}"/></svg>
    <p class="hint">${n1(vs[0]!)} kg → ${n1(vs.at(-1)!)} kg, din ${esc(r.start.slice(8))}.${esc(r.start.slice(5, 7))}.</p></section>`;
}

function history(r: Rx): string {
  if (!r.log.length) return '';
  return `<section class="card rv-hist"><div class="ch"><h2>Istoric</h2><span class="hint">${r.log.length}</span></div>
    <ul>${[...r.log].reverse().slice(0, 30).map((x) => `<li><span class="rv-ic">${EM.drop}</span><span><b>${esc(RX_SITES[x.site] ?? '')}</b><small>${esc(x.date.slice(8))}.${esc(x.date.slice(5, 7))} · ${esc(x.time)}</small></span><em>${num(x.amount)} ${esc(r.unit)}</em><button class="link" data-rx="ddel" data-v="${r.id}" data-d="${x.id}" aria-label="Șterge doza din ${esc(x.date)}">×</button></li>`).join('')}</ul></section>`;
}

export function rxvHtml(): string {
  const r = current();
  if (!r) { openId = ''; return `${back('Peptide', 'data-tab="pept"')}<p class="hint pad">Peptida nu mai există.</p>`; }
  const today = ctx.today();
  const since = rxSince(r, today);
  const color = r.color ?? PEP_COLORS[0]![0];
  return `<div class="rv${ctx.fresh ? ' in' : ''}" style="--pc:${esc(color)}">
    ${back('Peptide', 'data-tab="pept"')}
    ${emHero({ photo: 'kit', pos: '50% 60%', tint: color, kicker: `Peptida ta · din ${r.start.slice(8)}.${r.start.slice(5, 7)}`, title: r.name, big: { v: r.amount, dec: !Number.isInteger(r.amount), unit: r.unit, key: `rv-${r.id}` }, chips: [[rhythm(r.every), 'ritm'], [String(r.log.length), r.log.length === 1 ? 'doză notată' : 'doze notate'], [since == null ? '—' : since === 0 ? 'azi' : since === 1 ? 'ieri' : `acum ${since} z`, 'ultima']] })}
    ${orbit(r, today)}
    <div class="rv-acts">
      <button data-rxv="feel"><span>${EM.spark}</span>Cum mă simt</button>
      <button data-rxv="edit"><span>${EM.chev}</span>Schimbă</button>
      <button data-rx="toggle" data-v="${r.id}"><span>${EM.eye}</span>${r.on ? 'Pauză' : 'Repornesc'}</button>
      <button data-rx="del" data-v="${r.id}"><span>×</span>Șterge</button>
    </div>
    ${calendar(r, today)}
    <section class="card rv-sites"><h2>Locurile, pe rând</h2>${siteMap(RX_SITES, rxNextSite(r), r.log.map((x) => x.site))}</section>
    ${doseBars(r)}
    ${mornings(r, today)}
    ${weightSince(r)}
    ${history(r)}
    <section class="card rv-flags"><h2>Oprește și mergi la medic dacă apar</h2>
      <ul><li>Durere puternică de burtă care nu trece, cu sau fără vărsături</li><li>Puls în repaus mult peste obișnuitul tău, palpitații, amețeală la ridicare</li><li>Umflătură, căldură sau puroi la locul injecției, febră</li><li>Erupție pe tot corpul, umflarea feței sau greutate la respirat: 112</li></ul>
      <p class="hint">Doza, unitatea și ritmul le scrii tu. Aplicația nu propune, nu calculează și nu crește doze. Ce nu are aprobare și vine de pe piața gri nu are conținutul garantat.</p></section>
  </div>`;
}

/** The form to add a peptide or change one: name, dose and unit, rhythm, hour, colour. */
export function pepForm(r: Rx | null): string {
  const unit = r?.unit ?? 'UI';
  const every = r?.every ?? null;
  const col = r?.color ?? PEP_COLORS[0]![0];
  return `<h2>${r ? `Schimbă ${esc(r.name)}` : 'Adaugă o peptidă'}</h2>
    <p class="hint">Scrii tu doza și ritmul. Aplicația le notează și numără, fără să propună sau să calculeze ceva.</p>
    <label class="field">Numele<input id="pp-name" value="${esc(r?.name ?? '')}" placeholder="cum scrie pe ea" maxlength="40" autocomplete="off"></label>
    <label class="field">Doza ta<input id="pp-amt" type="text" inputmode="decimal" value="${r ? num(r.amount) : ''}" placeholder="o scrii tu"></label>
    <div class="field">Unitatea<div class="pp-seg" role="radiogroup">${PEP_UNITS.map((u) => `<button type="button" role="radio" data-ppu="${u}" aria-checked="${u === unit}" class="${u === unit ? 'on' : ''}">${u}</button>`).join('')}</div></div>
    <div class="field">Cât de des<div class="pp-seg wide" role="radiogroup">${[1, 2, 3, 7, 14].map((d) => `<button type="button" role="radio" data-ppe="${d}" aria-checked="${d === every}" class="${d === every ? 'on' : ''}">${d === 1 ? 'Zilnic' : `${d} zile`}</button>`).join('')}</div>
      <input id="pp-every" type="text" inputmode="numeric" value="${every ?? ''}" placeholder="alt număr" aria-label="La câte zile, alt număr" class="pp-every"></div>
    <div class="grid2"><label class="field">Ora<input id="pp-at" type="time" value="${esc(r?.at ?? '')}"></label>
      <label class="field">Notă<input id="pp-how" value="${esc(r?.how ?? '')}" placeholder="opțional" maxlength="60"></label></div>
    <div class="field">Culoarea ecranului<div class="pp-col">${PEP_COLORS.map(([c, n]) => `<button type="button" data-ppc="${c}" aria-label="${n}" aria-pressed="${c === col}" class="${c === col ? 'on' : ''}" style="--c:${c}"></button>`).join('')}</div></div>
    <button class="primary wide" data-rxv="save" data-v="${r?.id ?? ''}">${r ? 'Salvează' : 'Creează ecranul peptidei'}</button>`;
}

function feelSheet(r: Rx): string {
  const t = r.checks?.[ctx.today()];
  return `<h2>Cum te simți azi</h2><p class="hint">${esc(r.name)} · atinge ce ai observat.</p>
    <div class="pp-fx">${PEP_FX.map((x, i) => `<button type="button" data-ppfx="${i}" class="${t?.fx.includes(i) ? 'on' : ''}" aria-pressed="${!!t?.fx.includes(i)}">${esc(x)}</button>`).join('')}</div>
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
    if (k === 'ppc') document.querySelector<HTMLElement>('#sheet .sh')?.style.setProperty('--pc', d[k] ?? '');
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
    const hr = parseNum(document.querySelector<HTMLInputElement>('#pp-hr')?.value);
    r.checks ??= {};
    r.checks[ctx.today()] = { ...r.checks[ctx.today()], fx, ...(hr >= 30 && hr <= 220 ? { hr: Math.round(hr) } : {}) };
    ctx.commit(); ctx.close(); ctx.render();
    ctx.toast(fx.length ? `Notat: ${fx.length} ${fx.length === 1 ? 'efect' : 'efecte'}.` : 'Notat: o dimineață fără efecte.');
    return true;
  }
  if (a === 'save') {
    const val = (id: string) => document.querySelector<HTMLInputElement>(id)?.value ?? '';
    const unitPicked = pick('data-ppu');
    const unit = PEP_UNITS.find((u) => u === unitPicked) ?? 'UI';
    const x = { name: val('#pp-name').trim(), amount: parseNum(val('#pp-amt')), every: Math.round(parseNum(val('#pp-every'))), unit, at: val('#pp-at'), how: val('#pp-how').trim(), color: pick('data-ppc') || PEP_COLORS[0]![0] };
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

/** The tile on Peptide that opens a peptide's own screen, its countdown in its colour. */
export function pepTile(r: Rx): string {
  const today = ctx.today();
  const due = rxDueIn(r, today);
  const every = r.every ?? 0;
  const f = due == null || !every ? 0 : Math.max(0, Math.min(1, 1 - due / every));
  const word = !r.on ? 'pauză' : due == null ? '—' : due <= 0 ? 'AZI' : `${due}z`;
  return `<button class="pp-tile${r.on && due != null && due <= 0 ? ' hot' : ''}" data-tab="rxv" data-rxo="${r.id}" style="--pc:${esc(r.color ?? PEP_COLORS[0]![0])}">
    <span class="pp-ring"><svg viewBox="0 0 44 44" aria-hidden="true"><circle class="trk" cx="22" cy="22" r="18"/><circle class="arc" cx="22" cy="22" r="18" pathLength="100" stroke-dasharray="${(f * 100).toFixed(1)} 100"/></svg><b>${esc(word)}</b></span>
    <span class="pp-tt"><small>${esc(rhythm(r.every))}${r.at ? ` · ${esc(r.at)}` : ''}</small><b>${esc(r.name)}</b><span>${num(r.amount)} ${esc(r.unit)} · ${r.log.length} ${r.log.length === 1 ? 'doză notată' : 'doze notate'}</span></span>
    <i class="gt-go" aria-hidden="true">›</i>
  </button>`;
}

