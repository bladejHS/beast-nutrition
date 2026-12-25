/* CJC-1295 no DAC + Ipamorelin (2026-11-21): its own screen under Peptide, like Semaglutidă. The user set the schema
   and asked for tracking with the rules applied by the app: 5 nights on / 2 off, 12 weeks then 4 off, fasted 2 hours
   before and nothing 30 minutes after, +50 mcg after 2 tolerated weeks (automatically up to 200, by hand to 300), back
   50 when an increase brings side effects, abdomen left/right. The logic lives in logic/rx.ts. */
import { ctx, de, esc, parseAmount } from '../app.ts';
import { addDays, avgSleep, CJC_AUTO_MAX, CJC_FX, CJC_SCHEMA, cjcAdherence, cjcCycle, cjcDoseValid, cjcNextIn, cjcNextSite, cjcRaise, cjcTonight, cycleGrid, isCjc, recentFx, RX_SITES, type Rx } from '../logic/rx.ts';
import { bestWater, daysOfVial, dosesIn, mcgPerUnit, mlFor, U_PER_ML, unit, unitsFor, VIAL_MG, vialWarning, WATER_ML, type Vial } from '../logic/vial.ts';
import { back, dish, ring, shortDate } from './parts.ts';
import { ic } from './icons.ts';
import { doseCal, dueLine, dueRing, siteMap, syringeArt } from './pepviz.ts';

type View = 'now' | 'cycle' | 'dose' | 'labs';
const VIEWS: [View, string][] = [['now', 'Diseară'], ['cycle', 'Ciclul'], ['dose', 'Doza'], ['labs', 'Analize']];
let view: View = 'now';

const num = (v: number) => String(v).replace('.', ',');
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const plus30 = (t: string) => { const m = (Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) + 30) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const latestLab = (id: string) => ctx.get().labs.filter((x) => x.marker === id).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
const cjc = () => (ctx.get().rx ?? []).find(isCjc);
/** A dose typed in the app, with a comma or a dot. */
const readMcg = (id: string): number => {
  const el = document.getElementById(id);
  return el instanceof HTMLInputElement ? parseAmount(el.value) : NaN;
};
const doseField = (id: string, value: number) =>
  `<label class="field">Doza ta, mcg din fiecare peptidă<input id="${id}" type="text" inputmode="decimal" autocomplete="off" value="${num(value)}"></label>`;

function weightSince(from: string): [number, number] | null {
  const w = Object.entries(ctx.get().weights).sort(([a], [b]) => a.localeCompare(b));
  if (w.length < 2) return null;
  const before = [...w].reverse().find(([d]) => d <= from) ?? w[0]!;
  return [before[1], w.at(-1)![1]];
}

const PEP: Array<['cjc' | 'ipa', string]> = [['cjc', 'CJC-1295 no DAC'], ['ipa', 'Ipamorelin']];
const vialOf = (r: Rx, k: 'cjc' | 'ipa' | 'mix'): Vial | null => r.vials?.[k] ?? null;
/** The user's own vial holds both peptides (5 mg + 5 mg), so this is the default, and so are its numbers until
    they say otherwise. */
const isBlend = (r: Rx) => r.vials?.blend ?? true;
const MIX_DEFAULT: Vial = { mg: 5, ml: 5 };
const mixVial = (r: Rx) => vialOf(r, 'mix') ?? MIX_DEFAULT;

/** What to draw tonight: one number with a blended vial, two with separate vials. */
function syringe(r: Rx, mcg: number): string {
  if (isBlend(r)) {
    const v = mixVial(r);
    const u = unitsFor(v, mcg);
    const w = vialWarning(v, mcg);
    return `<p class="big"><b>${num(u)}</b>unități din flacon</p>${syringeArt([u])}
    <p class="hint">Pe seringa de insulină U-100 tragi până la gradația ${num(u)}, adică ${num(mlFor(v, mcg))} ml: ${mcg} mcg CJC și ${mcg} mcg Ipamorelin, fiindcă sunt amândouă în același flacon.</p>
    ${w ? `<p class="warn">${esc(w)}</p>` : ''}`;
  }
  const a = vialOf(r, 'cjc'), b = vialOf(r, 'ipa');
  if (!a || !b) return '<p class="hint">Spune la Doza ce flacoane ai, ca să îți arăt câte unități tragi.</p>';
  const ua = unitsFor(a, mcg), ub = unitsFor(b, mcg);
  const tot = Math.round((ua + ub) * 10) / 10;
  const ml = mlFor(a, mcg) + mlFor(b, mcg);
  const pair: [string, Vial][] = [['CJC-1295', a], ['Ipamorelin', b]];
  return `<p class="big"><b>${num(tot)}</b>unități în seringă</p>${syringeArt([ua, ub])}
  <p class="key"><span><i class="k-s1"></i>CJC, până la ${num(ua)}</span><span><i class="k-s2"></i>Ipamorelin, până la ${num(tot)}</span></p>
  <p class="hint">Pe seringa de insulină U-100 tragi întâi CJC, apoi Ipamorelin peste el. În total ${num(Math.round(ml * 1000) / 1000)} ml.</p>
  ${pair.map(([n, v]) => { const w = vialWarning(v, mcg); return w ? `<p class="warn">${n}: ${esc(w)}</p>` : ''; }).join('')}`;
}

const chips = (list: number[], cur: number | undefined, attr: string, k: string, suffix: string) =>
  `<div class="chips">${list.map((x) => `<button class="${cur === x ? 'on' : ''}" aria-pressed="${cur === x}" data-cj="${attr}" data-k="${k}" data-d="${x}">${num(x)}${suffix}</button>`).join('')}</div>`;

/** The numbers a mixed vial gives: what a unit is worth and how long it lasts. */
function vialLines(v: Vial, mcg: number, each: boolean): string {
  const w = vialWarning(v, mcg);
  return `<div class="line"><span>1 unitate</span><b>${num(Math.round(mcgPerUnit(v) * 10) / 10)} mcg${each ? ' din fiecare' : ''}</b></div>
    <div class="line"><span>${mcg} mcg${each ? ' din fiecare' : ''}</span><b>${unit(unitsFor(v, mcg))}, ${num(mlFor(v, mcg))} ml</b></div>
    <div class="line"><span>Îți ajunge</span><b>${dosesIn(v, mcg)} ${de(dosesIn(v, mcg))}injecții, cam ${daysOfVial(v, mcg)} ${de(daysOfVial(v, mcg))}zile</b></div>
    ${w ? `<p class="warn">${esc(w)}</p>` : ''}`;
}

/** Building the vial: what is in it, how much water, and what a unit is worth afterwards. */
function vialCard(r: Rx): string {
  const mcg = cjcTonight(r, ctx.today()).amount;
  const blend = isBlend(r);
  const pick = `<div class="seg"><button class="${blend ? 'on' : ''}" data-cj="vmode" data-d="1">Un flacon, amândouă</button><button class="${blend ? '' : 'on'}" data-cj="vmode" data-d="0">Două flacoane</button></div>`;
  let blocks: string;
  if (blend) {
    const v = mixVial(r);
    const rec = bestWater(v.mg, mcg);
    blocks = `<h3>Cât scrie pe flacon, din fiecare peptidă</h3>${chips(VIAL_MG, v.mg, 'vmg', 'mix', ' mg')}<p class="hint">În total ${num(v.mg * 2)} mg.</p>
      <h3>Apă bacteriostatică pusă în flacon</h3>${chips(WATER_ML, v.ml, 'vml', 'mix', ' ml')}${rec ? `<p class="hint">Recomandat: ${num(rec.ml)} ml.</p>` : ''}
      ${vialLines(v, mcg, true)}
      <p class="hint">Amândouă fiind în același flacon, o singură tragere îți dă și CJC, și Ipamorelin. Schimbă mai sus dacă flaconul tău e altfel.</p>`;
  } else {
    blocks = PEP.map(([k, name]) => {
      const v = vialOf(r, k);
      const rec = bestWater(v?.mg ?? 5, mcg);
      return `<h3>${name}, cât scrie pe flacon</h3>${chips(VIAL_MG, v?.mg, 'vmg', k, ' mg')}
        <h3>Apă bacteriostatică</h3>${chips(WATER_ML, v?.ml, 'vml', k, ' ml')}${v ? `<p class="hint">Recomandat: ${num(rec?.ml ?? 2)} ml.</p>` : ''}
        ${v ? vialLines(v, mcg, false) : '<p class="hint">Alege mărimea flaconului și apa, ca să calculez unitățile.</p>'}`;
    }).join('');
  }
  return `<section class="card"><h2>Flaconul</h2>
    ${pick}
    ${blocks}
    <p class="hint">Seringa de insulină U-100: ${U_PER_ML} ${de(U_PER_ML)}unități = 1 ml, deci o unitate = 0,01 ml.</p>
    <details class="sub"><summary>Cum se reconstituie</summary>
      <ol class="steps"><li>Șterge dopul cu alcool și lasă-l să se usuce.</li><li>Trage apa bacteriostatică în seringă și las-o să curgă încet pe peretele flaconului, nu direct pe pulbere.</li><li>Nu agita. Rotește ușor sau lasă-l să se dizolve singur, câteva minute.</li><li>Lichidul trebuie să fie limpede. Dacă rămâne tulbure sau are particule, nu îl folosi.</li><li>Ține flaconul la frigider, 2–8 °C, la întuneric. Pulberea nedesfăcută stă la congelator.</li><li>Scrie pe flacon data amestecării. Odată reconstituit, se folosește în 3–4 săptămâni.</li></ol>
      <p class="hint">Apa bacteriostatică (cu alcool benzilic) ține flaconul bun câteva săptămâni. Apa sterilă simplă e doar pentru o singură folosire.</p></details></section>`;
}

const schema = () => `<dl class="defs">${CJC_SCHEMA.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;

/** Tonight, decided by the rules. */
function tonight(r: Rx): string {
  const t = cjcTonight(r, ctx.today());
  const top = (h: string, p: string, left: number | null) => `<div class="due-h">${dueRing('cjc-xl', left, 3, { large: true })}<div><h2>${h}</h2><p>${p}</p></div></div>`;
  const d = r.log.find((x) => x.date === ctx.today());
  if (t.state === 'done' && d) {
    return `<section class="card"><div class="due-h"><span class="due" aria-hidden="true">${ring('due-cjc-xl', 1, true, '', 'xl')}</span><div><h2>Făcută, la ${d.time}</h2><p>${num(d.amount)} mcg din fiecare, ${(RX_SITES[d.site] ?? '').toLowerCase()}. Poți mânca de la ${plus30(d.time)}.</p></div></div></section>`;
  }
  if (t.state !== 'on') {
    const left = cjcNextIn(r, ctx.today());
    return `<section class="card">${top(t.state === 'rest' ? 'Azi, pauză' : 'Pauză între cicluri', `${esc(t.why)} Următoarea: ${dueLine(left).toLowerCase()}.`, left)}</section>`;
  }
  return `<section class="card">${top('Injecția de diseară', `${RX_SITES[cjcNextSite(r)]}, subcutanat, înainte de culcare.`, 0)}
    ${t.why ? `<p class="note">${esc(t.why)}</p>` : ''}
    ${doseField('cjc-amt', t.amount)}
    <label class="field">Când ai mâncat ultima dată?<select id="cjc-fast"><option value="">alege</option><option value="3">acum peste 3 ore</option><option value="2">acum 2–3 ore</option><option value="1">acum mai puțin de 2 ore</option></select></label>
    <div id="cjc-syr">${syringe(r, t.amount)}</div>
    <button class="primary wide" data-cj="dose">Notez injecția de acum</button></section>`;
}

function morning(r: Rx): string {
  const today = ctx.today();
  if (!r.log.some((x) => x.date === addDays(today, -1) || x.date === today)) return '';
  const c = r.checks?.[today] ?? { fx: [] };
  return `<section class="card"><h2>Cum ai dormit azi-noapte?</h2>
    <div class="seg">${SLEEP.map((l, i) => `<button class="${c.sleep === i + 1 ? 'on' : ''}" aria-pressed="${c.sleep === i + 1}" data-cj="sleep" data-d="${i + 1}">${l}</button>`).join('')}</div>
    <h3>Ce ai observat</h3>
    <div class="chips">${CJC_FX.map((f, i) => `<button class="${c.fx.includes(i) ? 'on' : ''}" aria-pressed="${c.fx.includes(i)}" data-cj="fx" data-d="${i}">${esc(f)}</button>`).join('')}</div>
    <p class="hint">Contează pentru creșterea dozei.</p></section>`;
}
const SLEEP = ['Prost', 'Slab', 'Mediu', 'Bine', 'Excelent'];

function grid(r: Rx): string {
  const weeks = cycleGrid(r, ctx.today());
  const CLS = { done: 'on', rest: 'rest', miss: 'miss', today: 'now', pause: 'fut', future: 'fut' } as const;
  return `<section class="card"><h2>Calendarul ciclului</h2>${doseCal(weeks.map((w) => w.map((c) => ({ label: String(Number(c.date.slice(8))), cls: CLS[c.state], title: `${shortDate(c.date)}${c.amount ? `, ${c.amount} mcg` : ''}` }))), { name: 'Calendarul ciclului, pe săptămâni', side: weeks.map((_, i) => String(i + 1)), head: false })}
    <p class="key"><span><i class="k-on"></i>făcută</span><span><i class="k-rest"></i>pauză 5/2</span><span><i class="k-miss"></i>sărită</span><span><i class="k-now"></i>azi</span></p></section>`;
}

function stats(r: Rx): string {
  const today = ctx.today();
  const ad = cjcAdherence(r, today);
  const sl = avgSleep(r, today);
  const w = weightSince(r.start);
  const kg = w ? Math.round((w[1] - w[0]) * 10) / 10 : null;
  return `<section class="card"><h2>De la start</h2><div class="recs">
    ${dish('Nopți făcute', `din cât cere schema, ${ad.pct}%`, String(ad.done))}
    ${sl == null ? '' : dish('Somnul', 'media ultimelor 7 dimineți, din 5', num(Math.round(sl * 10) / 10))}
    ${kg == null ? '' : dish('Greutatea', `din ${shortDate(r.start)}`, `${kg > 0 ? '+' : kg < 0 ? '−' : ''}${num(Math.abs(kg))} kg`)}</div></section>`;
}

function dose(r: Rx): string {
  const today = ctx.today();
  const up = cjcRaise(r, today);
  const auto = up.ok && up.next <= Math.min(r.cap ?? CJC_AUTO_MAX, CJC_AUTO_MAX);
  const fx = recentFx(r, today);
  const fxList = fx.size ? `<h3>Efecte în ultimele 7 zile</h3>${[...fx].map(([i, n]) => `<div class="line"><span>${esc(CJC_FX[i] ?? '')}</span><b>${n === 1 ? 'o dimineață' : `${n} dimineți`}</b></div>`).join('')}` : '';
  const own = `${doseField('cjc-set', r.amount)}
    <button class="ghost wide" data-cj="setdose">Setez doza mea</button>`;
  const now = `<p class="big"><b data-count="cjc-dose" data-to="${Math.round(r.amount)}">${num(r.amount)}</b>mcg din fiecare</p>`;
  if (r.manual) return `<section class="card">${now}
    <p>Doza o alegi tu. Aplicația nu o mai crește și nu o mai scade singură.</p>
    ${own}
    <button class="ghost wide" data-cj="auto">Revin la creșterea automată</button>
    ${fxList}</section>`;
  return `<section class="card">${now}
    <p>${r.amount < CJC_AUTO_MAX && !(r.cap != null && r.amount >= r.cap) ? 'Crește singură cu 50 mcg după 2 săptămâni la aceeași doză, dacă nu ai notat efecte în 7 zile, până la 200 mcg.' : r.cap != null && r.amount >= r.cap ? `Plafonată la ${r.cap} mcg: o creștere a adus efecte.` : 'Creșterea automată s-a oprit la 200 mcg.'}</p>
    <p class="hint">${esc(up.why)}</p>
    ${up.ok && !auto ? `<button class="ghost wide" data-cj="raise" data-d="${up.next}">Cresc manual la ${up.next} mcg</button>` : ''}
    ${own}
    <p class="hint">Dacă îți setezi singur doza, creșterea automată se oprește.</p>
    ${fxList}</section>`;
}

function labs(r: Rx): string {
  const row = (name: string, id: string, u: string) => { const x = latestLab(id); return dish(name, x ? (x.date < r.start ? `din ${shortDate(x.date)}, înainte de start` : `din ${shortDate(x.date)}`) : '', x ? `${num(x.value)} ${u}` : '<span class="none">fără rezultat</span>'); };
  return `<section class="card"><h2>Analize de urmărit</h2><div class="recs">${row('IGF-1', 'igf1', 'ng/mL')}${row('Glicemie pe nemâncate', 'glucose', 'mg/dL')}${row('HbA1c', 'hba1c', '%')}</div>
    <p class="hint">Înainte de start și la 6–8 săptămâni. La greutatea ta, sensibilitatea la insulină poate scădea.</p>
    <button class="ghost wide" data-tab="fuel" data-sub="labs">Adaugă în Analize</button></section>`;
}

export function cjcHtml(): string {
  const r = cjc();
  const today = ctx.today();
  const top = back('Peptide', 'data-tab="pept"');
  const note = '<p class="hint">Schema e aleasă de tine, nu prescrisă. Nu e un medicament aprobat și e pe lista interzisă WADA. Ipamorelinul poate crește foamea, ceea ce lucrează contra deficitului.</p>';
  if (!r) return `${top}<section class="card"><h2>Schema ta</h2>${schema()}
    <button class="primary wide" data-rx="cjc">Pornesc schema de azi</button></section>${note}`;
  const c = cjcCycle(r.start, today);
  const seg = `<nav class="seg" aria-label="CJC-1295 și Ipamorelin">${VIEWS.map(([k, l]) => `<button data-cj="view" data-d="${k}" class="${view === k ? 'on' : ''}" ${view === k ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>`;
  if (view === 'cycle') return `${top}${seg}
    <section class="card"><p class="big"><b>${c.phase === 'pause' ? c.pauseLeft : c.week}</b>${c.phase === 'pause' ? (c.pauseLeft === 1 ? 'zi de pauză rămasă' : `${de(c.pauseLeft)}zile de pauză rămase`) : `${c.week === 1 ? 'săptămână' : 'săptămâni'} din 8–12`}</p>
      <p class="hint">Apoi 4 săptămâni pauză.</p></section>
    ${grid(r)}${stats(r)}
    ${r.log.length ? `<details class="card"><summary><b>Istoric</b><small>${r.log.length}</small></summary>${[...r.log].reverse().slice(0, 40).map((x) => `<div class="line"><span>${shortDate(x.date)}, ${x.time}<small>${(RX_SITES[x.site] ?? '').toLowerCase()}</small></span><b>${num(x.amount)} mcg</b><button class="xs" data-rx="ddel" data-v="${r.id}" data-d="${x.id}" aria-label="Șterge doza din ${shortDate(x.date)}">${ic('close')}</button></div>`).join('')}</details>` : ''}
    <details class="card"><summary><b>Schema ta</b></summary>${schema()}<button class="ghost wide" data-rx="del" data-v="${r.id}">Șterg schema și istoricul</button></details>`;
  if (view === 'dose') return `${top}${seg}${dose(r)}${vialCard(r)}`;
  if (view === 'labs') return `${top}${seg}${labs(r)}
    <section class="card"><h2>Mergi la medic dacă apar</h2><ul class="flags"><li>Amorțeli care nu trec</li><li>Umflături mari</li><li>Palpitații</li><li>Dureri de cap puternice</li><li>Glicemia peste 100 pe nemâncate</li></ul></section>${note}`;
  return `${top}${seg}
    ${tonight(r)}
    ${morning(r)}
    <section class="card"><h2>Locul injecției</h2>${siteMap(RX_SITES, cjcNextSite(r), r.log.map((x) => x.site), 2)}</section>
    ${note}`;
}

export function cjcAction(el: HTMLElement): boolean {
  const a = el.dataset['cj'];
  if (!a) return false;
  const r = cjc();
  if (!r) return true;
  const today = ctx.today();
  if (a === 'view') { view = VIEWS.find(([k]) => k === el.dataset['d'])?.[0] ?? 'now'; ctx.render(); return true; }
  if (a === 'dose') {
    const t = cjcTonight(r, today);
    if (t.state !== 'on') { ctx.toast(t.why || 'Azi e notată deja.'); return true; }
    const fast = document.querySelector<HTMLSelectElement>('#cjc-fast')?.value ?? '';
    if (!fast) { ctx.toast('Spune când ai mâncat ultima dată.'); return true; }
    if (fast === '1') { ctx.toast('Schema cere stomacul gol: așteaptă să treacă 2 ore de la masă.'); return true; }
    const typed = readMcg('cjc-amt');
    const bad = cjcDoseValid(typed);
    if (bad) { ctx.toast(bad); return true; }
    const own = typed !== t.amount;
    const prev = { amount: r.amount, cap: r.cap, manual: r.manual };
    r.amount = typed;
    if (own) r.manual = true;
    else if (t.cap != null) r.cap = t.cap;
    const time = hhmm(new Date());
    const d = { id: `d${Date.now().toString(36)}`, date: today, time, amount: typed, site: cjcNextSite(r), fasted: Number(fast) };
    r.log.push(d);
    ctx.commit(); ctx.render();
    ctx.toast(`Notat: ${num(typed)} mcg, ${RX_SITES[d.site]}. Poți mânca de la ${plus30(time)}.`, () => {
      r.log = r.log.filter((y) => y !== d); r.amount = prev.amount;
      if (prev.cap == null) delete r.cap; else r.cap = prev.cap;
      if (prev.manual) r.manual = true; else delete r.manual;
      ctx.commit(); ctx.render();
    });
    return true;
  }
  if (a === 'vmode') {
    r.vials ??= {};
    r.vials.blend = el.dataset['d'] === '1';
  } else if (a === 'vmg' || a === 'vml') {
    const d = el.dataset['k'], k = d === 'cjc' || d === 'ipa' ? d : 'mix';
    const n = Number(el.dataset['d']);
    r.vials ??= {};
    const had = r.vials[k];
    const cur = had ?? (k === 'mix' ? MIX_DEFAULT : { mg: 5, ml: 2 });
    const next = a === 'vmg' ? { ...cur, mg: n } : { ...cur, ml: n };
    // The first time a vial size is picked, start from the water that makes the dose easiest to read.
    if (a === 'vmg' && !had) { const b = bestWater(n, cjcTonight(r, today).amount); if (b) next.ml = b.ml; }
    r.vials[k] = next;
  } else if (a === 'sleep' || a === 'fx') {
    const n = Number(el.dataset['d']);
    r.checks ??= {};
    const c = (r.checks[today] ??= { fx: [] });
    if (a === 'sleep') { if (c.sleep === n) delete c.sleep; else c.sleep = n; }
    else c.fx = c.fx.includes(n) ? c.fx.filter((x) => x !== n) : [...c.fx, n];
  } else if (a === 'setdose') {
    const n = readMcg('cjc-set');
    const bad = cjcDoseValid(n);
    if (bad) { ctx.toast(bad); return true; }
    r.amount = n;
    r.manual = true;
    ctx.toast(`Doza ta: ${num(n)} mcg din fiecare. Creșterea automată e oprită.`);
  } else if (a === 'auto') {
    delete r.manual;
    ctx.toast('Revenit la regulile automate.');
  } else if (a === 'raise') {
    const up = cjcRaise(r, today);
    if (up.ok) { r.amount = up.next; ctx.toast(`De diseară: ${up.next} mcg din fiecare.`); }
  }
  ctx.commit(); ctx.render();
  return true;
}

/** Typing tonight's dose redraws the syringe numbers without a full render, so the field keeps focus. */
export function cjcInput(t: HTMLInputElement): boolean {
  if (t.id !== 'cjc-amt') return false;
  const r = cjc();
  const box = document.getElementById('cjc-syr');
  if (!r || !box) return true;
  const n = parseAmount(t.value);
  box.innerHTML = cjcDoseValid(n) ? '<p class="hint">Scrie doza ca să îți arăt câte unități tragi.</p>' : syringe(r, n);
  return true;
}
