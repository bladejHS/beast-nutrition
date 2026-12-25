/* Peptide (2026-11-21, the user: "un tab cu peptide în NUTRIX, să muți semaglutida acolo"). One place for the
   prescribed peptides: semaglutide (screens/glp1.ts) and any other treatment a doctor prescribes (logic/rx.ts), with
   the questions and the labs for the endocrinologist. The app proposes no dose for anything here. */
import { ctx, de, esc } from '../app.ts';
import { labDef } from '../logic/labs.ts';
import { addDays, CJC_NAME, cjcCycle, cjcNextIn, cjcNextSite, isCjc, RX_SITES, rxNextSite, type Rx } from '../logic/rx.ts';
import { dish, back, listRow, ring, sect } from './parts.ts';
import { ic } from './icons.ts';
import { photoHero } from './hero.ts';
import { pepRow } from './rxview.ts';
import { autoTold, daysLeft } from './glp1.ts';
import { dueLine, dueRing } from './pepviz.ts';

const HORMONES = ['testo', 'testofree', 'lh', 'fsh', 'e2', 'shbg', 'prl', 'hct'];
const num = (v: number) => String(v).replace('.', ',');

/** The latest result of each hormone marker; the ones without a result are named in one line. */
function hormones(): string {
  const s = ctx.get();
  const seen = HORMONES.flatMap((id) => {
    const d = labDef(id), r = s.labs.filter((x) => x.marker === id).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    return d ? [{ name: d.name, value: r ? `${num(r.value)} ${d.unit}` : '' }] : [];
  });
  const none = seen.filter((x) => !x.value);
  return `${seen.filter((x) => x.value).map((x) => dish(esc(x.name), '', esc(x.value))).join('')}${none.length ? `<p class="hint">Fără rezultat încă: ${none.map((x) => esc(x.name.charAt(0) + (/^[A-Z]{2}/.test(x.name) ? x.name.slice(1) : x.name.slice(1).toLowerCase()))).join(', ')}.</p>` : ''}`;
}

function doctorCard(): string {
  return `<details class="card"><summary><b>Pentru consultul la endocrinolog</b></summary>
    <h3>Analizele de cerut</h3><p>Testosteron total și liber, LH, FSH, estradiol, SHBG, prolactină, hematocrit (hemoleucogramă). Pe lângă ele: glicemie, HbA1c, lipide, ficat.</p>
    <p class="hint">Dimineața între 7 și 10, pe nemâncate, după o noapte dormită. Nu a doua zi după un antrenament greu. Un testosteron scăzut se confirmă cu a doua recoltare.</p>
    <h3>Întrebări</h3>
    <ol class="steps"><li>Testosteronul meu e scăzut sau doar la limită, ținând cont de greutate?</li><li>Problema e la testicule sau la semnalul din creier (LH, FSH)?</li><li>Cât ar crește doar din slăbit, cu semaglutida pe care o fac?</li><li>Ce tratamente aprobate există pentru mine și cum îmi afectează fertilitatea?</li><li>Ce părere aveți despre kisspeptină, dat fiind că nu e aprobată ca tratament?</li><li>Ce analize de control și la ce interval, dacă pornim ceva?</li></ol>
    <h3>Ultimele valori din Analize</h3>${hormones()}
    <button class="ghost wide" data-tab="fuel" data-sub="labs">Adaugă rezultate în Analize</button></details>`;
}

/** One treatment in the list: its ring, its name, what is taken and when the next one is. */
const row = (attr: string, art: string, name: string, what: string, next: string) => `<button class="row pep" ${attr}>${art}<span><b>${esc(name)}</b><small>${esc(what)}</small>${next ? `<small class="when">${esc(next)}</small>` : ''}</span><i class="chev" aria-hidden="true"></i></button>`;

function cjcRow(): string {
  const today = ctx.today();
  const r = (ctx.get().rx ?? []).find(isCjc);
  if (!r) return row('data-tab="cjc"', dueRing('cjc', null, 7), 'CJC-1295 + Ipamorelin', '100 + 100 mcg seara, 5\u00a0nopți\u00a0din\u00a07', 'Neînceput');
  const c = cjcCycle(r.start, today), left = cjcNextIn(r, today);
  return row('data-tab="cjc"', dueRing('cjc', left, 3), 'CJC-1295 + Ipamorelin', `${num(r.amount)} mcg din fiecare, săptămâna\u00a0${c.week}`, c.phase === 'pause' ? `Pauză între cicluri, încă ${c.pauseLeft === 1 ? 'o zi' : `${c.pauseLeft} ${de(c.pauseLeft)}zile`}` : left === 0 ? 'Diseară' : dueLine(left));
}

const nextSite = (r: Rx) => (isCjc(r) ? cjcNextSite(r) : rxNextSite(r));

/** The last 14 days: a filled day for each one with a dose. */
function recent(): string {
  const s = ctx.get();
  const today = ctx.today();
  const all = new Set([...(s.rx ?? []).flatMap((r) => r.log.map((x) => x.date)), ...s.glp1.shots.map((x) => x.date)]);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const n = days.filter((d) => all.has(d)).length;
  return `<div class="cal two" role="img" aria-label="${n} ${n === 1 ? 'zi' : 'zile'} cu doze din ultimele 14">${[0, 7].map((k) => `<div style="--k:${k / 7}">${days.slice(k, k + 7).map((d) => `<i class="${all.has(d) ? 'on' : ''}${d === today ? ' now' : ''}">${Number(d.slice(8))}</i>`).join('')}</div>`).join('')}</div>`;
}

export function peptidesHtml(): string {
  autoTold();
  const s = ctx.get();
  const g = s.glp1;
  const list = (s.rx ?? []).filter((r) => !isCjc(r));
  const left = g.on ? daysLeft(g, ctx.today()) : null;
  const active = (s.rx ?? []).filter((r) => r.on).length + (g.on ? 1 : 0);
  const doses = g.shots.length + (s.rx ?? []).reduce((t, r) => t + r.log.length, 0);
  return `${back()}
  ${photoHero({ photo: 'kit', pos: '50% 38%', kicker: doses ? `${doses} ${doses === 1 ? 'doză notată' : `${de(doses)}doze notate`}` : 'Nicio doză notată', title: 'Peptide', big: { v: active, unit: active === 1 ? 'activă' : 'active', key: 'pept' }, sub: 'Fiecare are ecranul ei: ritmul, locurile, cum te simți.' })}
  ${sect('Peptidele tale')}
  <div class="list">
    ${row('data-tab="glp1"', dueRing('glp-l', left, 7), 'Semaglutidă', g.on ? `${num(g.mg)} mg pe săptămână` : 'Wegovy, o dată pe săptămână, cu medicul', g.on ? dueLine(left) || 'Prima injecție' : 'Neînceput')}
    ${cjcRow()}
    ${list.map((r) => pepRow(r, row)).join('')}
    <button class="row pep add" data-rxv="new"><span class="due" aria-hidden="true">${ring('due-add', 0, false, ic('plus'))}</span><span><b>Adaugă o peptidă</b><small>Numele, doza ta, ritmul și culoarea ei</small></span></button>
  </div>
  ${doses ? `${sect('Ultimele 14 zile')}<section class="chart-box">${recent()}</section>` : ''}
  ${sect('Analize și medic')}
  <div class="list">${listRow('data-tab="fuel" data-sub="labs"', 'Analize', 'Hormoni, glicemie, ficat, urmărite în timp', ic('vial'))}</div>
  ${doctorCard()}
  <p class="hint">Dozele le scrii tu; aplicația nu propune și nu calculează doze.</p>`;
}

export function peptidesAction(el: HTMLElement): boolean {
  const a = el.dataset['rx'];
  if (!a) return false;
  const s = ctx.get();
  s.rx ??= [];
  const v = el.dataset['v'] ?? '';
  const r = s.rx.find((x) => x.id === v);
  if (a === 'cjc') {
    if (!s.rx.some(isCjc)) s.rx.push({ id: `rx${Date.now().toString(36)}`, name: CJC_NAME, amount: 100, unit: 'µg', how: 'fiecare (CJC + Ipamorelin), seara la culcare, pe stomacul gol, 5 zile da / 2 pauză', doctor: '', start: ctx.today(), on: true, log: [] });
  } else if (a === 'toggle' && r) r.on = !r.on;
  else if (a === 'del' && r) {
    const before = [...s.rx];
    s.rx = s.rx.filter((x) => x !== r);
    ctx.commit();
    if (isCjc(r)) ctx.render();
    else { ctx.fresh = true; ctx.go('pept'); scrollTo(0, 0); }
    ctx.toast(`${r.name} șters, cu istoricul lui.`, () => { s.rx = before; ctx.commit(); ctx.render(); });
    return true;
  } else if (a === 'dose' && r) {
    const now = new Date();
    const dose = { id: `d${Date.now().toString(36)}`, date: ctx.today(), time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, amount: r.amount, site: nextSite(r) };
    r.log.push(dose);
    ctx.commit(); ctx.render();
    ctx.toast(`Notat: ${num(dose.amount)} ${r.unit}, ${RX_SITES[dose.site]}.`, () => { r.log = r.log.filter((y) => y !== dose); ctx.commit(); ctx.render(); });
    return true;
  } else if (a === 'ddel' && r) {
    const before = r.log;
    r.log = before.filter((x) => x.id !== el.dataset['d']);
    ctx.toast('Doză ștearsă.', () => { r.log = before; ctx.commit(); ctx.render(); });
  }
  ctx.commit(); ctx.render();
  return true;
}
