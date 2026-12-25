/* Semaglutide (Wegovy): its screen under Peptide, in four views, and the card on Acasă. See logic/glp1.ts for the rules
   and sources. */
import { ctx, dayLong, de, esc, n1, parseNum } from '../app.ts';
import { addDays } from '../logic/review.ts';
import { doseMl, due, glucoseFeedback, glucoseLevel, LADDER, nextSite, onOrAfter, SITES, titration, units, vialAge, vialLeft, weeklyRate, weeksAtDose, type Glp1, type GlucoseWhen } from '../logic/glp1.ts';
import { adjustedKg, BASELINE_LABS, labsCovered, phaseOf, phaseStates, PHASE_TITLE, PHASE_WHEN, proteinFloor, rateBandKg, type PhaseId } from '../logic/glp1plan.ts';
import { decide, freshAuto, quietDay } from '../logic/glp1auto.ts';
import { goalView } from '../logic/goal.ts';
import { trendAlpha, weightTrend } from '../logic/trend.ts';
import { classify, weightKey, type Demand } from '../logic/training.ts';
import { dayRating, latestKg, training } from './state.ts';
import { back, dish, listRow, switchRow } from './parts.ts';
import { ic, type IconName } from './icons.ts';
import { lineChart } from './chart.ts';
import { DRUGS, glp1WaterL } from '../logic/evidence.ts';
import { doseSteps, dueRing, paceScale, siteMap } from './pepviz.ts';

const DAYS = ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'];
const NAUSEA = ['Deloc', 'Ușoară', 'Deranjantă', 'Puternică'];
const mg = (v: number) => `${String(v).replace('.', ',')}&nbsp;mg`;
const shortDay = (d: string) => dayLong(d).replace(/^\w/, (c) => c.toUpperCase());
const num = (v: number) => String(v).replace('.', ',');
const ml3 = (v: number) => v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
const low = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

type View = 'shot' | 'plan' | 'sugar' | 'vial';
const VIEWS: [View, string][] = [['shot', 'Injecția'], ['plan', 'Protocol'], ['sugar', 'Glicemie'], ['vial', 'Flacon']];
let view: View = 'shot';

/** The day of the injection, as a switch. */
const dayPick = (g: Glp1) => `<p class="field">Ziua injecției</p><div class="seg">${DAYS.map((d, i) => `<button data-g="day" data-v="${i}" class="${g.day === i ? 'on' : ''}" aria-pressed="${g.day === i}" aria-label="${d}">${d.slice(0, 2)}</button>`).join('')}</div>`;

/** "5 UI (0,05 ml)" for a dose, when a vial is in use. */
function draw(g: Glp1, dose: number): string {
  const v = g.vial;
  if (!v) return '';
  return `${num(units(dose, v))}&nbsp;UI pe seringa U-100 (${ml3(doseMl(dose, v))}&nbsp;ml)`;
}

/** The vial: how much water, what each dose is in units, what is left and how old the mix is. */
function vialCard(g: Glp1): string {
  const today = ctx.today();
  const v = g.vial;
  if (!v) {
    return `<section class="card"><h2>Flacon cu pulbere</h2><p>Dacă ai un flacon de reconstituit în loc de stilou, aplicația calculează câte unități tragi pe seringa de insulină.</p>
      <button class="ghost wide" data-g="vial-on">Folosesc flacon</button></section>`;
  }
  const left = vialLeft(g) ?? 0;
  const age = vialAge(v, today);
  const weeksLeft = g.mg > 0 ? Math.floor(left / g.mg) : 0;
  return `<section class="card"><h2>Flacon și seringă</h2>
    <p class="big"><b>${num(units(g.mg, v))}</b>UI pentru ${mg(g.mg)}</p>
    <p class="hint">Concentrația e ${num(Math.round((v.mg / v.ml) * 100) / 100)} mg/ml, deci tragi ${ml3(doseMl(g.mg, v))} ml pe seringa U-100.</p>
    <p class="${left < g.mg ? 'warn' : ''}">În flacon au rămas cam ${num(Math.round(left * 100) / 100)} mg${left >= g.mg ? `, adică ${weeksLeft} ${weeksLeft === 1 ? 'doză' : 'doze'} de ${mg(g.mg)}` : ': nu mai ajunge pentru doza următoare'}.</p>
    ${age > 28 ? `<p class="warn">Flaconul e amestecat de ${age} ${de(age)}zile. Stabilitatea după reconstituire nu e garantată de producător pentru atât timp, iar fiecare înțepare în dop e un risc de contaminare.</p>` : `<p class="hint">Amestecat de ${age} ${age === 1 ? 'zi' : `${de(age)}zile`}.</p>`}
    <table class="tbl"><thead><tr><th>Doza</th><th>UI</th><th>ml</th></tr></thead><tbody>${LADDER.map((x) => `<tr class="${x === g.mg ? 'now' : ''}"><td>${mg(x)}</td><td>${num(units(x, v))}</td><td>${ml3(doseMl(x, v))}</td></tr>`).join('')}</tbody></table>
    <p class="hint">Seringa U-100: 100 UI = 1 ml, deci 1 UI = 0,01 ml. Doar seringi U-100; o seringă U-40 dă altă doză.</p></section>
  <section class="card"><h2>Ce ai în flacon</h2>
    <div class="grid2"><label class="field">Semaglutidă, mg<input id="glp-vmg" type="number" inputmode="decimal" step="0.5" min="0" value="${v.mg}"></label>
    <label class="field">Apă bacteriostatică, ml<input id="glp-vml" type="number" inputmode="decimal" step="0.5" min="0" value="${v.ml}"></label></div>
    <label class="field">Reconstituit pe<input id="glp-mixed" type="date" value="${esc(v.mixed)}"></label>
    <button class="primary wide" data-g="vial-save">Salvează</button>
    <button class="lnk" data-g="vial-off">Folosesc stilou, nu flacon</button></section>
  <section class="card"><h2>Cum se reconstituie</h2>
    <ol class="steps"><li>Mâini spălate, dopurile ambelor flacoane șterse cu alcool și lăsate să se usuce.</li>
      <li>Tragi ${num(v.ml)} ml apă bacteriostatică (${num(v.ml * 100)} UI, adică ${v.ml > 1 ? `${Math.ceil(v.ml)} seringi pline de 1 ml` : 'o seringă de 1 ml'}) și o lași să curgă încet pe peretele flaconului, nu direct pe pulbere.</li>
      <li>Nu agita. Rotești ușor până se limpezește complet; dacă rămâne tulbure sau cu particule, nu-l folosi.</li>
      <li>Ține-l în frigider, la 2–8 °C, ferit de lumină. Nu-l congela.</li>
      <li>Seringă nouă la fiecare injecție, ac de 29–31G, sub piele, la locul din rotație.</li></ol></section>`;
}

/** The line that says what to do about the next injection. */
function dueText(g: Glp1, today: string): { title: string; text: string; act: boolean } {
  const d = due(g, today);
  switch (d.kind) {
    case 'today': return { title: `Injecția de azi: ${mg(g.mg)}`, text: `${g.vial ? `Tragi ${draw(g, g.mg)}. ` : ''}Locul: ${SITES[nextSite(g)]}.`, act: true };
    case 'late': return { title: `Ai sărit doza de ${esc(dayLong(d.missed))}`, text: `Următoarea e peste mai mult de 2 zile, așa că o faci acum, ${mg(g.mg)}${g.vial ? `, adică ${draw(g, g.mg)}` : ''}. Apoi revii la ziua obișnuită, la cel puțin 3 zile distanță.`, act: true };
    case 'skip': return { title: 'Sari doza ratată', text: `Doza de ${esc(dayLong(d.missed))} nu se mai face: următoarea e ${esc(dayLong(d.next))}, la mai puțin de 2 zile. Nu dubla niciodată doza.`, act: false };
    case 'restart': return { title: 'Peste 2 săptămâni fără doză', text: 'Nu reîncepe singur de la doza de acum: medicul decide de la ce treaptă repornești, de obicei mai jos, ca să nu revină greața.', act: true };
    case 'upcoming': return { title: `Următoarea injecție: ${esc(dayLong(d.date))}`, text: `${d.days === 1 ? 'Mâine' : `Peste ${d.days} ${de(d.days)}zile`}, ${mg(g.mg)}${g.vial ? `: ${draw(g, g.mg)}` : ''}.`, act: false };
    default: return { title: '', text: '', act: false };
  }
}

const dayGap = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

/** Days to the next injection for the ring: 0 today, negative when late, null before the first one. */
export function daysLeft(g: Glp1, today: string): number | null {
  const d = due(g, today);
  if (d.kind === 'today') return 0;
  if (d.kind === 'upcoming') return d.days;
  if (d.kind === 'skip') return dayGap(today, d.next);
  if (d.kind === 'late' || d.kind === 'restart') return -1;
  return null;
}

/** On Azi: only when there is something to do (inject, a missed dose, the nausea question the day after). */
export function glp1Card(today: string): string {
  const g = ctx.get().glp1;
  if (!g?.on) return '';
  if (today === ctx.today()) autoTold();
  const d = due(g, today);
  const last = g.shots.at(-1);
  const ask = last && last.nausea == null && today > last.date && today <= addDays(last.date, 3);
  if (d.kind === 'upcoming' && !ask) return '';
  const t = dueText(g, today);
  return `<section class="card" aria-label="Semaglutidă">
    ${d.kind !== 'upcoming' ? `<p class="kick">Semaglutidă</p><h2>${t.title}</h2><p>${t.text}</p>${t.act ? '<button class="primary wide" data-g="shot">Am făcut injecția</button>' : ''}` : ''}
    ${ask ? `<p class="kick">După doza de ${esc(dayLong(last.date))}</p><h2>Cum a fost greața?</h2><div class="chips four">${NAUSEA.map((n, i) => `<button data-g="nausea" data-v="${i}">${n}</button>`).join('')}</div>` : ''}
  </section>`;
}

function rateLine(weights: Record<string, number>): string {
  const r = weeklyRate(weights);
  if (r == null) return '<p class="hint">Ritmul apare după două săptămâni de cântăriri.</p>';
  const loss = -r;
  return `${paceScale(loss)}<p class="${loss > 1.5 ? 'warn' : 'hint'}">În ultimele 2 săptămâni ${kgPace(loss)}. Ținta e să scadă cu 0,5–1% pe săptămână.</p>`;
}

/** The pace in kilograms; a weight that rises is not told as one lost. */
function kgPace(loss: number): string {
  const kg = n1(Math.abs(loss) * latestKg() / 100);
  return kg === '0,0' ? 'greutatea a stat pe loc' : `greutatea ${loss < 0 ? 'a crescut' : 'a scăzut'} cu cam ${kg} kg pe săptămână`;
}

function stepText(g: Glp1, weights: Record<string, number>): string {
  const st = titration(g, weights, ctx.today());
  switch (st.kind) {
    case 'held': return 'Aplicația ține treapta pe loc. Motivul e la Protocol, la „Ce face aplicația singură”; se ridică de la sine când condiția dispare.';
    case 'wait': return `Mai rămâi ${st.weeks} ${st.weeks === 1 ? 'săptămână' : 'săptămâni'} pe doza asta: fiecare treaptă ține cel puțin 4 săptămâni.`;
    case 'data': return 'Ai 4 săptămâni pe doza asta, dar prea puține cântăriri ca să știm ritmul. Cântărește-te zilnic, dimineața.';
    case 'lowsugar': return 'Ai avut o glicemie sub 70 mg/dL în ultimele 2 săptămâni: nu urca doza până nu vorbești cu medicul, și nu sări mesele din plan.';
    case 'nausea': return 'Greața a fost deranjantă după ultimele doze: rămâi pe doza asta încă 4 săptămâni. Urci doar când stomacul s-a liniștit.';
    case 'fast': return `Slăbești ${n1(st.rate)}% pe săptămână, prea repede: crește riscul de mușchi pierdut și de calculi biliari. Nu urca doza, mănâncă toată proteina și discută cu medicul dacă doza trebuie scăzută.`;
    case 'hold': return `Slăbești ${n1(st.rate)}% pe săptămână, exact în țintă. Nu e nevoie să urci doza: rămâi aici cât timp ritmul se ține.`;
    case 'up': return `${st.rate < 0.05 ? 'Greutatea nu mai scade' : `Ritmul a scăzut la ${n1(st.rate)}% pe săptămână`} după 4+ săptămâni bine tolerate. Poți discuta cu medicul treapta următoare: ${mg(st.to)}.`;
    case 'top': return `Ești pe doza maximă de întreținere. ${st.rate < 0.05 ? 'O greutate care stă pe loc' : `Ritmul de ${n1(st.rate)}% pe săptămână`} e normal spre final: platoul vine de obicei după 60–68 de săptămâni.`;
  }
}

function setup(g: Glp1): string {
  const today = ctx.today();
  return `<section class="card"><h2>Pornește</h2>
    <p>Doar cu rețetă și cu produsul din farmacie. Aplicația ține evidența și îți spune ce arată cântarul; doza o stabilește medicul.</p>
    <label class="field">Prima injecție<input id="glp-start" type="date" value="${esc(g.start || onOrAfter(today, g.day))}"></label>
    ${dayPick(g)}
    <p class="hint">Dacă duminica e zi de odihnă, alege sâmbătă seara: greața din prima zi cade pe ziua liniștită.</p>
    <button class="primary wide" data-g="on">Pornește cu ${mg(LADDER[0])}</button></section>`;
}

/* ---- What the app applies by itself (2026-11-22). The rules live in logic/glp1auto.ts and write nothing but
   State.glp1: never the macros, never the training, never the dose in milligrams. */

/** Runs the rules and applies them. Called once per render of this screen; returns true when something changed. */
export function autoRun(): boolean {
  const s = ctx.get();
  const g = s.glp1;
  const a = (g.auto ??= freshAuto());
  const today = ctx.today();
  if (!a.on || !g.on) { a.phase = undefined; return false; }

  const week = weekDemand();
  const baseline = s.labs.filter((r) => BASELINE_LABS.some((id) => id === r.marker)).map((r) => r.date).sort();
  const phase = PHASE_TITLE[phaseOf(g, atGoal())];
  const { set, entries, lapsed } = decide(g, a, { today, week, weights: s.weights, lastLabs: baseline.at(-1) ?? '', phase });

  if (set.day != null) g.day = set.day;
  if (set.hold != null) g.hold = set.hold;
  for (const e of entries) a.log.push({ ...e, id: `a${Date.now().toString(36)}${a.log.length}` });
  if (entries.some((e) => e.kind === 'labs')) a.recheck = today;
  a.phase = phase;
  if (a.log.length > 30) a.log = a.log.slice(-30);
  if (lapsed && a.no) delete a.no.hold;
  const acted = set.day != null || set.hold != null || entries.length > 0;
  if (acted || lapsed) ctx.commit();
  return acted;
}

/** How hard each weekday of the training week is, Monday first; nulls when it cannot be read. */
function weekDemand(): (Demand | null)[] {
  try {
    const f = ctx.get().fuel, t = training();
    const rules = { limits: f.limits, weights: f.weights, boxStrength: f.boxStrength };
    return Array.from({ length: 7 }, (_, i) => classify(t.week[i] ?? [], rules).demand);
  } catch { return [null, null, null, null, null, null, null]; }
}

/** The same rules where the day of the injection is only shown: the list and the card on Acasă must not name another day
 *  than the screen itself does. What changed is told at once; taking it back stays on that screen. */
export function autoTold(): void {
  if (!autoRun()) return;
  const last = ctx.get().glp1.auto?.log.at(-1);
  if (last) ctx.toast(`Semaglutidă: ${low(last.text)}`);
}

/** True when the final weight has been reached, read the same way Corp reads it. */
function atGoal(): boolean {
  const s = ctx.get();
  if (!s.goal || !s.plan) return false;
  const st = goalView(s.goal, weightTrend(s.weights, trendAlpha(s.plan.phase)), s.plan.phase, ctx.today()).state;
  return st === 'reached' || st === 'stop' || st === 'band';
}

const AUTO_ICON: Record<string, IconName> = { day: 'calendar', hold: 'clock', release: 'check', labs: 'vial', phase: 'spark' };

function autoCard(g: Glp1): string {
  const a = g.auto ?? freshAuto();
  const log = [...a.log].reverse().slice(0, 6);
  return `<section class="card"><h2>Ce face aplicația singură</h2>
    ${switchRow('data-g="auto"', a.on, 'Aplică protocolul', 'Ziua injecției, blocarea treptei și controlul la 3 luni')}
    ${g.hold ? '<p class="warn">Treapta următoare e blocată de aplicație.</p>' : ''}
    ${log.length
      ? `<ul class="did">${log.map((e) => `<li>${ic(AUTO_ICON[e.kind] ?? 'check')}<span>${esc(e.text)}<small>${esc(shortDay(e.date))}</small></span>${e.undo ? `<button class="lnk" data-g="unauto" data-v="${esc(e.id)}">Anulează</button>` : ''}</li>`).join('')}</ul>`
      : `<p class="hint">${a.on ? 'Încă nimic de aplicat. Regulile se verifică de fiecare dată când deschizi ecranul.' : 'Oprit: nimic nu se aplică singur.'}</p>`}
    <p class="hint">Nu atinge niciodată caloriile, macronutrienții sau antrenamentul și nu schimbă doza în miligrame: aceea rămâne a medicului.</p>
  </section>`;
}

/* ---- The whole protocol, five phases (2026-11-21). A tick is done, an empty circle
   is still to do, no circle means the app cannot tell. Numbers are the user's own; no dose is proposed beyond the
   label's ladder. See logic/glp1plan.ts for the arithmetic and the sources. */

interface ProtoItem { ok: boolean | null; title: string; body: string; act?: string }

function protoPhases(): { id: PhaseId; items: ProtoItem[] }[] {
  const s = ctx.get();
  const g = s.glp1;
  const p = s.profile, plan = s.plan;
  if (!p) return [];
  const today = ctx.today();
  const kg = latestKg();
  const adj = adjustedKg(p.heightCm, kg, p.sex);
  const floor = proteinFloor(adj);
  const [lo, hi] = rateBandKg(kg);
  const covered = labsCovered(s.labs);
  const r = weeklyRate(s.weights);
  const loss = r == null ? null : -r;
  const weighs = Object.keys(s.weights).length;
  const waist = s.measures.some((m) => m.waist);
  const lifts = strengthDays(today);
  const micro = s.supps.some((x) => /multivitamin|omega|vitamina d|d3/i.test(`${x.ingredient} ${x.product}`));
  const protein = plan?.macros.p ?? 0;
  const reverse = plan?.phase === 'maintain';

  return [
    { id: 'before', items: [
      { ok: !!g.screened, title: 'Contraindicațiile, trecute cu medicul',
        body: g.screened
          ? `Bifat pe ${esc(shortDay(g.screened))}.`
          : 'Eliminatorii: carcinom medular tiroidian sau MEN2, la tine sau în familie; pancreatită în trecut; boală inflamatorie intestinală; gastropareză; litiază biliară. Bifează după ce medicul le-a trecut cu tine.',
        act: g.screened ? undefined : 'screen' },
      { ok: covered >= BASELINE_LABS.length - 2, title: `Analizele de start: ${covered} din ${BASELINE_LABS.length}`,
        body: 'HbA1c, glicemie, insulină, LDL, HDL, trigliceride, ALT, creatinină, lipază, TSH, vitamina D, B12. Lipaza de la început nu pune diagnostic, dar e valoarea față de care se citește una viitoare. Se repetă la 3 luni.',
        act: covered >= BASELINE_LABS.length - 2 ? undefined : 'labs' },
      { ok: weighs >= 7 && waist, title: 'Măsurătorile de referință',
        body: `${weighs >= 7 ? `${weighs} ${de(weighs)}cântăriri notate` : `${weighs ? `Doar ${weighs}` : 'Nicio'} ${weighs < 2 ? 'cântărire' : 'cântăriri'}: ritmul se citește din media pe 7 zile, nu dintr-o valoare`}. ${waist ? 'Talia e notată.' : 'Notează și talia: pe un deficit cu forță, ea se mișcă atunci când cântarul stă.'} Plus pozele de progres și încărcările de la care pleci.`,
        act: weighs >= 7 && waist ? undefined : 'body' },
      { ok: !!s.goal, title: 'Ținta finală',
        body: s.goal ? `${String(s.goal.kg).replace('.', ',')} kg. Aplicația oprește deficitul când trendul ajunge acolo.` : 'Fără ea nu există fază de menținere și nici ieșire: slăbitul nu are unde să se termine.',
        act: s.goal ? undefined : 'body' },
    ] },
    { id: 'titrate', items: [
      { ok: g.on ? weeksAtDose(g) >= 4 : null, title: 'Patru săptămâni pe fiecare treaptă',
        body: `Treptele sunt ${LADDER.map((x) => String(x).replace('.', ',')).join(', ')} mg pe săptămână, minimum 4 săptămâni pe fiecare. Doza de 7,2 mg există din martie 2026, dar numai după ce 2,4 mg a fost tolerată cel puțin 4 săptămâni.` },
      { ok: loss == null ? null : loss >= 0.5, title: 'Cea mai mică doză care dă ritmul',
        body: `Nu doza maximă tolerată. Ținta e ${n1(lo)}–${n1(hi)} kg pe săptămână la ${n1(kg)} kg${loss != null ? `; acum ${kgPace(loss)}` : ''}. Dacă o treaptă de jos ține ritmul și proteina și forța sunt la locul lor, rămâi acolo.` },
      { ok: g.shots.slice(-2).every((x) => (x.nausea ?? 0) < 2) && g.shots.length > 0 ? true : null, title: 'Greața, ținută sub control',
        body: 'Porții mici, mâncat încet, oprit la primul semn de sătul, mai puține grăsimi în ziua injecției. Dacă greața e deranjantă, treapta se repetă, nu se urcă. Regulile de mai jos.' },
    ] },
    { id: 'cut', items: [
      { ok: loss == null ? null : loss >= 0.5 && loss <= 1, title: 'Ritmul, nu viteza',
        body: `${loss == null ? 'Apare după două săptămâni de cântăriri.' : loss < 0.05 ? 'Acum greutatea nu scade.' : `Acum ${n1(loss)}% pe săptămână.`} Sub 0,5% e prea lent, peste 1% începi să plătești în masă slabă. Două kilograme pe săptămână nu e un succes, e semnalul că mănânci prea puțin.` },
      { ok: protein ? protein >= floor : null, title: `Proteina: ${protein ? `${protein} g` : 'de calculat'}, pragul ${floor} g`,
        body: `La ${n1(kg)} kg și ${num(p.bf)}% grăsime, referința pentru proteină e greutatea ajustată, ${n1(adj)} kg: pe greutatea totală ai supraestima. ${protein ? protein >= floor ? 'Planul tău e peste prag.' : `Planul dă ${protein} g: sub prag pentru un deficit ținut cu GLP-1.` : ''} Proteina se mănâncă prima la fiecare masă: când apetitul e suprimat, ce rămâne în farfurie nu trebuie să fie carnea.` },
      { ok: lifts == null ? null : lifts >= 2, title: `Forță de 3 ori pe săptămână${lifts == null ? '' : `: ${lifts} în ultimele 7 zile`}`,
        body: 'Nu e „exercițiu”, e tratamentul care decide dacă pierzi grăsime sau mușchi. Fără el intri în statistica de 25–40% masă slabă, care e aceeași și la dietă simplă fără haltere: nu e un efect al medicamentului.' },
      { ok: null, title: 'Indicatorul e forța, nu cântarul',
        body: 'Dacă încărcările din aplicația de antrenament se țin sau cresc în timp ce greutatea scade, pierzi grăsime. Dacă forța scade două săptămâni la rând, protocolul e rupt: mănânci prea puțin, prea puțină proteină, sau cobori prea repede. Nu se urcă doza atunci.' },
      { ok: null, title: 'Volumul nu crește în deficit',
        body: 'Instinctul e să adaugi serii și cardio. Greșit: recuperarea e deja compromisă. Încărcările rămân mari, volumul moderat, iar cardio-ul stă pe mers în pantă, bicicletă și vâslit, nu pe alergare, pentru genunchi.' },
      { ok: micro, title: 'Micronutrienți și fibre',
        body: 'Cu aportul tăiat de medicament, carențele devin reale. Multivitamine, vitamina D, omega-3, fibre din legume la fiecare masă, magneziu pentru constipație.',
        act: micro ? undefined : 'supp' },
    ] },
    { id: 'hold', items: [
      { ok: null, title: 'Șase până la douăsprezece luni la ținta atinsă',
        body: 'Nu oprești medicamentul când ajungi la greutatea-țintă. Greutatea nouă trebuie să devină normalul fiziologic, nu un punct prin care ai trecut. Aici se câștigă sau se pierde tot.' },
      { ok: null, title: 'Testul obiceiurilor',
        body: `Dacă ${floor} g de proteină și trei antrenamente pe săptămână încă îți cer voință, nu ești de partea cealaltă a podului, ești pe el. Obiceiurile automate sunt condiția de ieșire, nu numărul de pe cântar.` },
    ] },
    { id: 'exit', items: [
      { ok: reverse ? true : null, title: 'Întâi urcă caloriile, apoi coboară doza',
        body: `Ordinea contează și e contraintuitivă. Întâi caloriile urcă la mențineri, apoi se scade doza. Invers, cu doza jos peste un deficit, apetitul revine peste calorii mici: exact rețeta de rebound.${reverse ? ' Ești deja în faza asta.' : ''}`,
        act: reverse ? undefined : 'plan' },
      { ok: null, title: 'Coborârea, în trepte de luni',
        body: 'Nu se întrerupe brusc. Trepte lungi, cu greutatea și apetitul urmărite la fiecare pas. Peste 2 săptămâni fără doză, medicul decide de la ce treaptă se repornește.' },
      { ok: null, title: 'Ce te așteaptă dacă oprești fără asta',
        body: 'Jumătate dintre oameni renunță în primul an, 70% în doi. După oprire se recâștigă în medie două treimi din ce s-a pierdut. Obezitatea e boală cronică: a rămâne pe tratament nu e un eșec, e o opțiune pe care o discuți cu medicul.' },
      { ok: null, title: 'Forța nu se oprește niciodată',
        body: 'Nici în menținere, nici după. E singura parte din protocol care nu are dată de final.' },
    ] },
  ];
}

/** Strength sessions done in the last 7 days, or null when the training log says nothing about them. */
function strengthDays(today: string): number | null {
  try {
    const t = training();
    let n = 0, known = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, -i);
      const dp = dayRating(d, t);
      if (i && dp.known) known++;
      const hard = dp.done.some((x) => { const k = weightKey(x); return k === 'workout' || k === 'amrap'; });
      if (hard) n++;
    }
    return known ? n : null;
  } catch { return null; }
}

function protocolHtml(): string {
  const g = ctx.get().glp1;
  const states = phaseStates(phaseOf(g, atGoal()));
  const btn: Record<string, string> = {
    screen: '<button class="ghost" data-g="screen">Medicul le-a trecut cu mine</button>',
    labs: '<button class="ghost" data-tab="fuel" data-sub="labs">Deschide Analize</button>',
    body: '<button class="ghost" data-tab="corp">Deschide Rapoarte</button>',
    supp: '<button class="ghost" data-tab="fuel" data-sub="supp">Suplimente</button>',
    plan: '<button class="ghost" data-tab="plan">Deschide Planul meu</button>',
  };
  // only the phase in progress is open; the rest collapse, so the card is a map and not a wall
  const body = protoPhases().map(({ id, items }) => {
    const st = states[id];
    const known = items.filter((x) => x.ok != null), done = known.filter((x) => x.ok).length;
    const where = st === 'now' ? 'Ești aici' : st === 'done' ? 'Trecută' : '';
    const small = [PHASE_WHEN[id], known.length ? `${done} din ${known.length} bifate` : ''].filter(Boolean).join(', ');
    return `<details class="sub phase ${st}"${st === 'now' ? ' open' : ''}><summary><b>${PHASE_TITLE[id]}</b>${where ? `<em>${where}</em>` : ''}<small>${small}</small></summary>
      <ul class="todo">${items.map((x) => `<li class="${x.ok == null ? '' : x.ok ? 'ok' : 'no'}"><i aria-hidden="true">${x.ok ? ic('check') : ''}</i><div><b>${x.title}</b>${x.ok === false ? '<span class="sr"> (de făcut)</span>' : ''}<p>${x.body}</p>${x.act ? btn[x.act] ?? '' : ''}</div></li>`).join('')}</ul>
    </details>`;
  }).join('');
  return `<section class="card"><h2>Protocolul, pe faze</h2>
    <p>Proteina decide dacă pierzi grăsime sau mușchi, forța decide același lucru din altă direcție, medicamentul decide dacă ții deficitul, iar ieșirea decide dacă păstrezi rezultatul. În ordinea asta.</p>
    <p class="hint">Bifat e făcut, cercul gol e de făcut, iar fără cerc e ce aplicația nu poate ști. Doza rămâne a medicului: aici sunt doar treptele din prospect și ce controlezi tu.</p>
    <div class="folds">${body}</div>
    <p class="hint">Surse: prospectul Wegovy; STEP 1 (−14,9% la 68 de săptămâni) și substudiul DEXA; extensia STEP 1 (două treimi recâștigate la un an după oprire); SELECT (rezultate cardiovasculare); Norton despre masă slabă și masă musculară; ISSN 2017 și Helms 2014 pentru proteină.</p>
  </section>`;
}

const RULES = [
  ['Proteina întâi', 'La fiecare masă începi cu proteina. Pofta scade, iar ce lași în farfurie să nu fie proteina.'],
  ['Forță de 2–3 ori pe săptămână', 'Fără ea, până la 40% din kilogramele pierdute pot fi mușchi.'],
  ['Mic înainte de antrenament', 'Ceva ușor, cu 60–90 de minute înainte. Mesele mari și grase agravează greața.'],
  ['Apă 3–4 litri și fibre', 'Constipația și deshidratarea sunt cele mai frecvente efecte.'],
  ['Mănânci încet, te oprești la sătul', 'Semnalul de sațietate vine mai devreme. Porțiile mici, de mai multe ori, merg mai bine.'],
  ['Fără deficit în plus', 'Medicamentul face deficitul. Nu tăia mai mult decât ținta din aplicație.'],
];

export function glp1Html(): string {
  // the rules run before the screen is built, so what they changed is already on it (never re-renders from here)
  autoRun();
  const s = ctx.get();
  const g = s.glp1;
  const today = ctx.today();
  const top = back('Peptide', 'data-tab="pept"');
  const steps = '<p class="hint">Fiecare treaptă cel puțin 4 săptămâni. Nu urci dacă slăbești deja 0,5–1% pe săptămână sau dacă greața e puternică.</p>';
  if (!g.on) {
    return `${top}${setup(g)}
    <section class="card"><h2>Treptele din prospect</h2>${doseSteps(LADDER, -1, 0)}${steps}</section>
    ${protocolHtml()}${glucoseCard(g)}${evidenceCard()}${redFlags()}`;
  }
  const seg = `<nav class="seg" aria-label="Semaglutidă">${VIEWS.map(([k, l]) => `<button data-g="view" data-v="${k}" class="${view === k ? 'on' : ''}" ${view === k ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>`;
  if (view === 'plan') return `${top}${seg}${autoCard(g)}${protocolHtml()}${rulesCard()}${evidenceCard()}${redFlags()}`;
  if (view === 'sugar') return `${top}${seg}${glucoseCard(g)}${labsRow()}`;
  if (view === 'vial') return `${top}${seg}${vialCard(g)}`;
  const t = dueText(g, today);
  const weeks = weeksAtDose(g);
  const last = g.shots.at(-1);
  return `${top}${seg}
  <section class="card"><div class="due-h">${dueRing('glp', daysLeft(g, today), 7, { large: true })}<div><h2>${t.title}</h2><p>${t.text}</p></div></div>
    ${t.act ? '<button class="primary wide" data-g="shot">Am făcut injecția</button>' : ''}
    ${last ? `<p class="hint">Ultima: ${esc(dayLong(last.date))}, ${mg(last.mg)}, ${low(SITES[last.site] ?? '')}.${last.nausea != null ? ` Greața: ${low(NAUSEA[last.nausea] ?? '')}.` : ''}</p>` : ''}
    ${siteMap(SITES, nextSite(g), g.shots.map((x) => x.site))}</section>
  <section class="card"><h2>${weeks ? `${weeks === 1 ? 'O săptămână' : `${weeks} ${de(weeks)}săptămâni`} pe ${mg(g.mg)}` : `Încă nicio doză de ${mg(g.mg)}`}</h2>${doseSteps(LADDER, g.mg, weeks)}
    <p class="coach">${stepText(g, s.weights)}</p>
    <p class="field">Doza prescrisă acum de medic, în mg</p><div class="seg">${LADDER.map((x) => `<button data-g="mg" data-v="${x}" class="${g.mg === x ? 'on' : ''}" aria-pressed="${g.mg === x}">${String(x).replace('.', ',')}</button>`).join('')}</div>
    <p class="hint">Aplicația doar propune. Schimbi doza aici după ce ai vorbit cu medicul.</p></section>
  <section class="card"><h2>Ritmul</h2>${rateLine(s.weights)}</section>
  ${redFlags()}
  ${g.shots.length ? `<details class="card"><summary><b>Istoric</b><small>${g.shots.length}</small></summary>${[...g.shots].reverse().slice(0, 12).map((x, k) => `<div class="line"><span>${esc(shortDay(x.date))}<small>${low(SITES[x.site] ?? '')}</small></span><b>${mg(x.mg)}</b><button class="xs" data-g="del" data-v="${g.shots.length - 1 - k}" aria-label="Șterge doza din ${esc(dayLong(x.date))}">${ic('close')}</button></div>`).join('')}</details>` : ''}
  <details class="card"><summary><b>Ziua injecției și oprirea</b></summary>${dayPick(g)}
    <p class="hint">Între două doze trebuie să treacă cel puțin 3 zile; aplicația ține cont când muți ziua.</p>
    <button class="ghost wide" data-g="off">Opresc tratamentul</button>
    <p class="hint">La oprire, o parte mare din greutate revine de obicei în primul an. Hotărăște oprirea cu medicul și păstrează obiceiurile din aplicație.</p></details>`;
}

const rulesCard = () => `<section class="card"><h2>Cum mănânci pe semaglutidă</h2><ul class="notes">${RULES.map(([a, b]) => `<li><h3>${a}</h3><p>${b}</p></li>`).join('')}</ul></section>`;
const labsRow = () => `<div class="list">${listRow('data-tab="fuel" data-sub="labs"', 'Analize', 'Glicemia și HbA1c din laborator', ic('vial'))}</div>`;

/** The evidence review of December 2026: where the medicines stand, and what keeps the muscle on them. */
function evidenceCard(): string {
  const kg = latestKg();
  return `<details class="card"><summary><b>Medicamentele, decembrie 2026</b></summary>
    <div class="recs">${DRUGS.map((d) => dish(esc(d.name), `${esc(d.how)}. ${esc(d.status)}.`, esc(d.loss))).join('')}</div>
    <p class="hint">Scăderea medie din studiile mari, inclusiv cei care au oprit tratamentul. Medicul alege, nu aplicația.</p>
    <h3>Ca să pierzi grăsime, nu mușchi</h3>
    <p>Orice metodă de slăbit ia cam un sfert din kilograme din masa slabă, și medicamentele la fel. Pe tratament: proteină cel puțin 1,6 g pe kg în 3–4 mese, grăsimi cel puțin 0,8 g pe kg, 25–35 g de fibre, cel puțin ${num(glp1WaterL(kg))} l de apă pe zi (35 ml pe kg) și antrenament de forță.</p>
    <p class="hint">La oprire: după semaglutidă, cam două treimi din kilograme au revenit într-un an; după tirzepatidă, 14% din greutate. Hotărăște oprirea cu medicul. „Peptidele de cercetare” cumpărate online nu au puritatea sau doza controlate.</p></details>`;
}

const WHEN: Record<GlucoseWhen, string> = { fasting: 'Pe nemâncate', post: 'La 2 h după masă', other: 'Altă oră' };
const isWhen = (v: string): v is GlucoseWhen => Object.hasOwn(WHEN, v);
const LEVEL_WORD = { low: 'sub limită', ok: 'în limite', raised: 'puțin crescută', high: 'crescută' } as const;
const LEVEL_TONE = { low: 'bad', ok: 'good', raised: 'warn', high: 'bad' } as const;
let gWhen: GlucoseWhen = 'fasting';

/** Blood sugar from the user's meter, with the feedback (logic/glp1.ts glucoseFeedback). */
function glucoseCard(g: Glp1): string {
  const list = g.glucose ?? [];
  const fb = glucoseFeedback(list, ctx.today(), g.start);
  const seen = list.slice(-12);
  const last = list.at(-1);
  return `<section class="card">${last ? `<p class="big"><b>${last.mg}</b>mg/dL, ${LEVEL_WORD[glucoseLevel(last)]}</p><p class="hint">${WHEN[last.when]}, ${esc(dayLong(last.date))} la ${esc(last.time)}</p>` : '<h2>Glicemie</h2>'}
    ${lineChart({ key: 'glu', name: 'Glicemia', unit: 'mg/dL', dec: 0, span: 60, marks: true, band: [70, 140], points: seen.map((x) => ({ d: `${x.date}T${x.time}`, v: x.mg, tone: LEVEL_TONE[glucoseLevel(x)], note: `${x.time}, ${low(WHEN[x.when])}` })) })}
    <div class="${fb.level === 'urgent' || fb.level === 'doctor' ? 'warn' : 'note'}"><p><b>${esc(fb.title)}</b></p><p>${esc(fb.text)}</p></div></section>
  <section class="card"><h2>Notează o măsurătoare</h2>
    <div class="seg">${Object.entries(WHEN).map(([k, l]) => `<button data-g="gwhen" data-v="${k}" class="${gWhen === k ? 'on' : ''}" aria-pressed="${gWhen === k}">${l}</button>`).join('')}</div>
    <div class="grid2"><label class="field">Glicemia, mg/dL<input id="glp-gl" type="text" inputmode="numeric" autocomplete="off"></label><button class="primary" data-g="gadd">Notează</button></div>
    <p class="hint">Pe nemâncate: 70–99 normal, 100–125 puțin crescută. La 2 ore după masă: sub 140. Glucometrul e un ghid; diagnosticul îl pune medicul, din laborator.</p>
    ${list.length ? `<details class="sub"><summary>Ultimele măsurători<small>${list.length}</small></summary>${[...list].reverse().slice(0, 8).map((x) => `<div class="line"><span>${esc(shortDay(x.date))}<small>${x.time}, ${low(WHEN[x.when])}, ${LEVEL_WORD[glucoseLevel(x)]}</small></span><b>${x.mg}</b><button class="xs" data-g="gdel" data-v="${x.id}" aria-label="Șterge măsurătoarea de ${x.mg}">${ic('close')}</button></div>`).join('')}</details>` : ''}
  </section>`;
}

function redFlags(): string {
  return `<section class="card"><h2>Mergi imediat la medic dacă</h2>
    <ul class="flags"><li>Ai o durere puternică sus în abdomen, care merge spre spate (pancreatită)</li><li>Te doare sub coaste în dreapta, ai febră sau pielea galbenă (vezica biliară)</li><li>Vărsăturile nu se opresc sau nu poți ține lichidele</li><li>Ai o umflătură la gât sau o răgușeală care nu trece</li></ul>
    <p class="hint">Contraindicat la carcinom medular tiroidian sau MEN2, la tine sau în familie. Analize la început și la 3 luni: glicemie, HbA1c, lipide, ficat, rinichi, lipază, TSH, vitamina D și B12. Spune la evaluarea medicală SRI că iei tratamentul.</p></section>`;
}

export function glp1Action(el: HTMLElement): boolean {
  const a = el.dataset['g'];
  if (!a) return false;
  const s = ctx.get();
  const g = s.glp1;
  const today = ctx.today();
  const v = el.dataset['v'] ?? '';
  if (a === 'view') { view = VIEWS.find(([k]) => k === v)?.[0] ?? 'shot'; ctx.render(); return true; }
  if (a === 'day') {
    g.day = Number(v);
    // a day chosen by hand is not moved back to the quiet one
    const quiet = quietDay(weekDemand()), au = (g.auto ??= freshAuto());
    if (quiet != null && quiet !== g.day) au.no = { ...au.no, day: quiet };
  }
  else if (a === 'on') {
    const start = (document.querySelector<HTMLInputElement>('#glp-start')?.value || onOrAfter(today, g.day));
    Object.assign(g, { on: true, start, mg: LADDER[0] });
  } else if (a === 'off') {
    g.on = false;
    ctx.toast('Tratament oprit. Istoricul rămâne.', () => { g.on = true; ctx.commit(); ctx.render(); });
  }
  else if (a === 'mg') { g.mg = Number(v); }
  else if (a === 'shot') {
    const shot = { date: today, mg: g.mg, site: nextSite(g) };
    g.shots.push(shot);
    ctx.commit(); ctx.render();
    ctx.toast(`Notat: ${String(shot.mg).replace('.', ',')} mg, ${SITES[shot.site]}.`, () => { g.shots = g.shots.filter((x) => x !== shot); ctx.commit(); ctx.render(); });
    return true;
  } else if (a === 'nausea') { const last = g.shots.at(-1); if (last) last.nausea = Number(v); }
  else if (a === 'del') {
    const before = g.shots;
    g.shots = before.filter((_, i) => i !== Number(v));
    ctx.toast('Doză ștearsă.', () => { g.shots = before; ctx.commit(); ctx.render(); });
  }
  else if (a === 'gwhen') {
    if (isWhen(v)) gWhen = v;
    const typed = document.querySelector<HTMLInputElement>('#glp-gl')?.value ?? '';
    ctx.render();
    const box = document.querySelector<HTMLInputElement>('#glp-gl');
    if (box) box.value = typed;
    return true;
  }
  else if (a === 'gadd') {
    const mgdl = parseNum(document.querySelector<HTMLInputElement>('#glp-gl')?.value);
    if (!(mgdl >= 20 && mgdl <= 600)) { ctx.toast('Scrie glicemia în mg/dL, de exemplu 92.'); return true; }
    const now = new Date();
    const x = { id: `g${Date.now().toString(36)}`, date: today, time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, mg: Math.round(mgdl), when: gWhen };
    (g.glucose ??= []).push(x);
    ctx.commit(); ctx.render();
    ctx.toast(`Notat: ${x.mg} mg/dL, ${WHEN[x.when].toLowerCase()}.`, () => { g.glucose = (g.glucose ?? []).filter((y) => y !== x); ctx.commit(); ctx.render(); });
    return true;
  }
  else if (a === 'gdel') {
    const before = g.glucose ?? [];
    g.glucose = before.filter((x) => x.id !== v);
    ctx.toast('Măsurătoare ștearsă.', () => { g.glucose = before; ctx.commit(); ctx.render(); });
  }
  else if (a === 'auto') {
    const au = (g.auto ??= freshAuto());
    au.on = !au.on;
    delete au.no;
    if (!au.on) { g.hold = false; au.phase = undefined; }
    ctx.commit(); ctx.render();
    ctx.toast(au.on ? 'Pornit: aplicația aplică protocolul singură.' : 'Oprit: nimic nu se mai aplică singur.');
    return true;
  }
  else if (a === 'unauto') {
    const au = g.auto;
    const e = au?.log.find((x) => x.id === v);
    if (au && e?.undo) {
      const no = (au.no ??= {});
      if (e.undo.day != null) { no.day = g.day; g.day = e.undo.day; }
      if (e.undo.hold != null) { no.hold = !e.undo.hold; g.hold = e.undo.hold; }
      au.log = au.log.filter((x) => x !== e);
      ctx.commit(); ctx.render();
      ctx.toast('Anulat. Regula nu se mai aplică până când condiția se schimbă.');
      return true;
    }
  }
  else if (a === 'screen') {
    g.screened = today;
    ctx.commit(); ctx.render();
    ctx.toast('Notat: contraindicațiile trecute cu medicul.', () => { delete g.screened; ctx.commit(); ctx.render(); });
    return true;
  }
  else if (a === 'vial-on') { g.vial = { mg: 10, ml: 2, mixed: today }; }
  else if (a === 'vial-off') {
    const before = g.vial;
    g.vial = null;
    ctx.toast('Flaconul e scos.', () => { g.vial = before; ctx.commit(); ctx.render(); });
  }
  else if (a === 'vial-save') {
    const val = (id: string) => Number((document.querySelector<HTMLInputElement>(id)?.value ?? '').replace(',', '.'));
    const vmg = val('#glp-vmg'), vml = val('#glp-vml');
    const mixed = document.querySelector<HTMLInputElement>('#glp-mixed')?.value || today;
    if (!(vmg > 0 && vml > 0 && vml <= 5)) { ctx.toast('Scrie miligramele din flacon și mililitrii de apă (până la 5 ml).'); return true; }
    g.vial = { mg: vmg, ml: vml, mixed };
    ctx.commit(); ctx.render();
    ctx.toast(`${num(g.mg)} mg = ${num(units(g.mg, g.vial))} UI.`);
    return true;
  }
  ctx.commit(); ctx.render();
  return true;
}
