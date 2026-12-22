/* Peptide (2026-11-21, the user: "un tab cu peptide în NUTRIX, să muți semaglutida acolo"). One place for the
   prescribed peptides: semaglutide (screens/glp1.ts) and any other treatment a doctor prescribes (logic/rx.ts), with
   the questions and the labs for the endocrinologist. The app proposes no dose for anything here. */
import { ctx, esc } from '../app.ts';
import { labDef } from '../logic/labs.ts';
import { addDays, CJC_NAME, cjcCycle, cjcNextIn, cjcNextSite, isCjc, RX_SITES, rxNextSite, type Rx } from '../logic/rx.ts';
import { back, listRow } from './parts.ts';
import { EM, emHero } from './ember.ts';
import { pepTile } from './rxview.ts';
import { daysLeft } from './glp1.ts';
import { countdownRing, pepIn } from './pepviz.ts';
import { pmSect, pmStrip } from './premium.ts';

const HORMONES = ['testo', 'testofree', 'lh', 'fsh', 'e2', 'shbg', 'prl', 'hct'];
const num = (v: number) => String(v).replace('.', ',');

/** The latest result of each hormone marker, as a small table. */
function hormoneTable(): string {
  const s = ctx.get();
  const rows = HORMONES.map((id) => { const r = s.labs.filter((x) => x.marker === id).sort((a, b) => a.date.localeCompare(b.date)).at(-1); const d = labDef(id)!; return `<div class="line"><span>${esc(d.name)}</span><b>${r ? `${num(r.value)} ${esc(d.unit)}` : '–'}</b></div>`; });
  return rows.join('');
}

function doctorCard(): string {
  return `<details class="card"><summary><b>Pentru consultul la endocrinolog</b></summary>
    <h3>Analizele de cerut</h3><p>Testosteron total și liber, LH, FSH, estradiol, SHBG, prolactină, hematocrit (hemoleucogramă). Pe lângă ele: glicemie, HbA1c, lipide, ficat.</p>
    <p class="hint">Dimineața între 7 și 10, pe nemâncate, după o noapte dormită. Nu a doua zi după un antrenament greu. Un testosteron scăzut se confirmă cu a doua recoltare.</p>
    <h3>Întrebări</h3>
    <ol class="ticks"><li>Testosteronul meu e scăzut sau doar la limită, ținând cont de greutate?</li><li>Problema e la testicule sau la semnalul din creier (LH, FSH)?</li><li>Cât ar crește doar din slăbit, cu semaglutida pe care o fac?</li><li>Ce tratamente aprobate există pentru mine și cum îmi afectează fertilitatea?</li><li>Ce părere aveți despre kisspeptină, dat fiind că nu e aprobată ca tratament?</li><li>Ce analize de control și la ce interval, dacă pornim ceva?</li></ol>
    <h3>Ultimele valori din Analize</h3>${hormoneTable()}
    <button class="ghost wide" data-f="sub" data-v="labs">Adaugă rezultate în Analize</button></details>`;
}

/** The tile that opens the CJC-1295 + Ipamorelin screen, like the semaglutide one. */
function cjcTile(): string {
  const today = ctx.today();
  const r = (ctx.get().rx ?? []).find(isCjc);
  const left = r ? cjcNextIn(r, today) : null;
  const c = r ? cjcCycle(r.start, today) : null;
  const line = !r ? 'Schema ta: 100 + 100 mcg seara, 5 nopți din 7' : c!.phase === 'pause' ? `Pauză între cicluri · încă ${c!.pauseLeft} zile` : `Săptămâna ${c!.week} din 8–12 · ${num(r.amount)} mcg din fiecare`;
  return `<button class="glp-tile${left === 0 ? ' hot' : ''}" data-tab="cjc">
    ${countdownRing(left, 'CJC-1295 + Ipamorelin')}
    <span class="gt-t"><small>GH · seara, înainte de culcare</small><b>CJC-1295 + Ipamorelin</b><span>${line}</span></span>
    <i class="gt-go" aria-hidden="true">›</i>
  </button>`;
}

const nextSite = (r: Rx) => (isCjc(r) ? cjcNextSite(r) : rxNextSite(r));

/** The last 14 days: a mark for each day a treatment was taken. */
function recent(): Array<{ label: string; on: boolean; now?: boolean }> {
  const s = ctx.get();
  const today = ctx.today();
  const all = [...(s.rx ?? []).flatMap((r) => r.log.map((x) => x.date)), ...s.glp1.shots.map((x) => x.date)];
  return Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i - 13);
    return { label: date.slice(8), on: all.includes(date), now: date === today };
  });
}

export function peptidesHtml(): string {
  const s = ctx.get();
  const g = s.glp1;
  const list = (s.rx ?? []).filter((r) => !isCjc(r));
  const left = g.on ? daysLeft(g, ctx.today()) : null;
  const active = (s.rx ?? []).filter((r) => r.on).length + (g.on ? 1 : 0);
  const doses = g.shots.length + (s.rx ?? []).reduce((t, r) => t + r.log.length, 0);
  return `${back()}
  ${emHero({ photo: 'kit', pos: '50% 55%', kicker: doses ? `${doses} doze notate` : 'Nicio doză notată', title: 'Peptide', big: { v: active, unit: active === 1 ? 'activă' : 'active', key: 'pept' }, sub: 'Fiecare peptidă are ecranul ei: ritmul, locurile, cum te simți.' })}
  <div class="pm pep${pepIn()}">
  ${doses ? pmStrip(recent(), 'Ultimele 14 zile') : ''}
  ${pmSect('Peptidele tale')}
  <button class="glp-tile${left != null && left <= 0 ? ' hot' : ''}" data-tab="glp1">
    ${countdownRing(left, 'Semaglutidă')}
    <span class="gt-t"><small>GLP-1 · o dată pe săptămână</small><b>Semaglutidă</b><span>${g.on ? `${num(g.mg)} mg pe săptămână · ${g.shots.length} ${g.shots.length === 1 ? 'injecție notată' : 'injecții notate'}` : 'Wegovy cu medicul: doze, zile, ritm'}</span></span>
    <i class="gt-go" aria-hidden="true">›</i>
  </button>
  ${cjcTile()}
  ${list.map(pepTile).join('')}
  <button class="pp-add" data-rxv="new"><span>${EM.plus}</span><b>Adaugă o peptidă</b><small>Numele, doza ta în UI, mg, µg sau ml, ritmul și culoarea. Primește ecranul ei.</small></button>
  ${pmSect('Analize și context')}
  <div class="list">
    ${listRow('data-f="sub" data-v="labs"', 'Analize', 'Hormoni, glicemie, ficat: urmărite în timp')}
  </div>
  ${doctorCard()}
  <p class="hint pad">Dozele le scrii tu; aplicația nu propune și nu calculează doze.</p></div>`;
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
  } else if (a === 'ddel' && r) r.log = r.log.filter((x) => x.id !== el.dataset['d']);
  ctx.commit(); ctx.render();
  return true;
}
