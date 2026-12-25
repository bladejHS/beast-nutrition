/* 2026-11-14: the end of the diet (goal card on Corp), blood tests (a section of Mai mult) and the training
   supplement stack (on Suplimente). Kept apart from body.ts and fuel.ts, which only call in here. */
import { ctx, de, esc, n0, n1, parseAmount, parseNum } from '../app.ts';
import { afterSelection, BAND, dateRo, FORCE_CAP, goalPace, goalView, milestones, paceCap, STOP_WEEKS, stopWeeks, type GoalPace } from '../logic/goal.ts';
import { GROUP_NAME, history, homa, LABS, labDef, labStatus, type LabDef } from '../logic/labs.ts';
import { trendAlpha, weightTrend } from '../logic/trend.ts';
import { MAX_RATE } from '../logic/calc.ts';
import { addDays } from '../logic/review.ts';
import type { Goal } from '../logic/goal.ts';
import type { Supp } from '../logic/wellness.ts';
import { ic } from './icons.ts';
import { sect, shortDate } from './parts.ts';
import { freshFuel, latestKg, trainingTime } from './state.ts';
import { planAuto } from './weekly.ts';

const kg = (v: number) => n1(v);
const minus = (time: string, min: number) => { const [h = 0, m = 0] = time.split(':').map(Number); const t = ((h * 60 + m - min) % 1440 + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

// ---- Goal -----------------------------------------------------------------------------------------------------

/** What the goal's date asks for today, from the trend (null without a goal, a date, or outside a cut). */
export function currentPace(): GoalPace | null {
  const s = ctx.get();
  if (!s.goal || !s.plan || !s.profile) return null;
  const now = weightTrend(s.weights, trendAlpha('cut')).at(-1)?.trend ?? s.profile.weightKg;
  return goalPace(s.goal, now, ctx.today(), paceCap(s.goal, MAX_RATE));
}

export function goalCard(): string {
  const s = ctx.get();
  const today = ctx.today();
  const g = s.goal;
  const form = (label: string) => `<form id="goalf">
    <div class="grid2"><label class="field">Greutatea finală, kg<input name="kg" type="text" inputmode="decimal" required value="${g ? String(g.kg).replace('.', ',') : ''}" placeholder="105"></label>
    <label class="field">Până la data<input name="by" type="date" value="${g?.by ?? ''}" min="${today}"></label></div>
    <label class="check"><input type="checkbox" name="early" ${g?.stopEarly !== false && g ? 'checked' : ''}><span>E o selecție: opresc deficitul cu ${STOP_WEEKS} săptămâni înainte, ca testele să le dau la menținere</span></label>
    <label class="check"><input type="checkbox" name="force" ${g?.force ? 'checked' : ''}><span>Prind ținta la dată chiar peste limita sigură (până la ${FORCE_CAP}% pe săptămână; rămâne doar pragul minim de calorii)</span></label>
    <button class="primary wide">${label}</button></form>`;
  if (!g || !s.plan) return `<section class="goal">${sect('Ținta finală')}
    <p class="hint">Greutatea și data la care vrei s-o atingi. Caloriile se calculează din ritmul cerut de dată și se recalculează singure. Când tendința ajunge acolo, aplicația te scoate singură din deficit și păstrează greutatea într-o bandă de ±${kg(BAND)} kg.</p>${form('Salvează ținta')}</section>`;
  const v = goalView(g, weightTrend(s.weights, trendAlpha(s.plan.phase)), s.plan.phase, today, s.plan.gain);
  const bar = s.plan.phase === 'cut' && v.now != null ? `<div class="way"><i class="track"><u data-bar="goal-way" data-to="${Math.max(0, Math.min(1, v.done)).toFixed(3)}"></u></i><p><span>${kg(g.from)} kg</span><b>${kg(v.now)} kg acum</b><span>${kg(g.kg)} kg</span></p></div>` : '';
  const sel = g.by ? `<p class="hint">${stopWeeks(g) ? 'Selecția' : 'Data'}: ${esc(dateRo(g.by))}${v.weeksToBy != null ? `, peste ${Math.max(0, Math.round(v.weeksToBy))} ${de(Math.max(0, Math.round(v.weeksToBy)))}săptămâni` : ''}. ${stopWeeks(g) ? `Deficitul se oprește cu ${STOP_WEEKS} săptămâni înainte.` : 'Greutatea e ținta pentru ziua asta.'}</p>` : '';
  return `<section class="goal">${sect(esc(v.title))}${bar}<p>${esc(v.text)}</p>${paceLine(currentPace())}${sel}
    <details class="sub"><summary>Schimbă ținta</summary>${form('Salvează')}<button class="ghost wide" data-goal="off">Șterge ținta</button></details></section>
  ${roadCard()}`;
}

/** What the date asks for and what the calories aim at (2026-11-28). */
function paceLine(p: GoalPace | null): string {
  const goal = ctx.get().goal;
  if (!p || !goal) return '';
  const want = `Ca să ajungi la ${kg(goal.kg)} kg până pe ${esc(dateRo(p.deadline))} îți trebuie ${kg(p.needKg)} kg pe săptămână (${n1(p.needPct)}% din greutate).`;
  if (goal.force) return `<p class="warn">${want} Ai ales să prinzi ținta peste limita sigură${p.capped ? `, așa că deficitul merge la maximum ${FORCE_CAP}% pe săptămână: ajungi pe ${esc(dateRo(p.deadline))} în jur de ${kg(p.at)} kg` : ''}. Pierzi mai multă forță și refacerea e mai grea: dacă performanța scade două săptămâni la rând, debifează opțiunea.</p>`;
  if (p.capped) return `<p class="warn">${want} E peste limita sigură de ${n1(p.pct)}% pe săptămână, așa că deficitul merge la limită: ajungi pe ${esc(dateRo(p.deadline))} în jur de ${kg(p.at)} kg. Ca să prinzi ținta, mută data mai târziu.</p>`;
  return `<p class="hint">${want} Ritmul și caloriile urmează singure data asta, cel mult 1% pe săptămână.</p>`;
}

/** The weight the road asks for on each date, and the trend on the dates already passed. */
function roadCard(): string {
  const s = ctx.get();
  const g = s.goal;
  if (!g?.by || s.plan?.phase !== 'cut') return '';
  const points = weightTrend(s.weights, trendAlpha(s.plan.phase));
  const rows = milestones(g, points, ctx.today());
  if (!rows.length) return '';
  const now = rows.find((r) => r.kind !== 'past' && r.kind !== 'next');
  const last = points.at(-1);
  const head = now ? `<p class="big"><b>${kg(now.kg)}</b>kg până pe ${esc(shortDate(now.date))}</p><p class="hint">Atât ar trebui să arate tendința la următorul reper ca să fii pe drum.${last ? ` Acum e ${kg(last.trend)} kg.` : ''}</p>` : '';
  const row = (m: (typeof rows)[number]) => {
    const diff = m.got != null ? m.got - m.kg : null, ok = diff != null && diff <= 0.2;
    const small = m.kind === 'by' ? (stopWeeks(g) ? 'selecția, la menținere' : 'ziua ta') : m.kind === 'stop' ? 'se oprește deficitul' : diff == null ? '' : ok ? `ai avut ${kg(m.got ?? m.kg)} kg` : `cu ${kg(diff)} kg peste`;
    return `<div class="line ms${ok ? ' ok' : ''}"><span>${ok ? ic('check') : ''}${esc(shortDate(m.date))}${small ? `<small>${small}</small>` : ''}</span><b>${kg(m.kg)} kg</b></div>`;
  };
  return `<section class="card"><h2>Greutatea pe date</h2>${head}
    ${rows.slice(0, 5).map(row).join('')}${rows.length > 5 ? `<details class="sub"><summary>Toate reperele<small>${rows.length}</small></summary>${rows.slice(5).map(row).join('')}</details>` : ''}
    <p class="hint">Drumul de la ${kg(g.line?.kg ?? g.from)} kg la ${kg(g.kg)} kg, cu același procent pe săptămână. Bifat: tendința a fost sub reper în ziua aceea.</p></section>`;
}

/** Keeps the plan's rate on what the date asks for, so the weekly review and the chart judge by it. Once a render. */
export function goalSync(): boolean {
  const s = ctx.get();
  const g = s.goal;
  if (!g || !s.plan || s.plan.phase !== 'cut') return false;
  let changed = false;
  if (g.by && !g.line) {
    const now = weightTrend(s.weights, trendAlpha(s.plan.phase)).at(-1)?.trend;
    if (now != null) { g.line = { date: ctx.today(), kg: Math.round(now * 10) / 10 }; changed = true; }
  }
  const p = currentPace();
  if (p && Math.abs(s.plan.ratePct - p.pct) >= 0.01) { s.plan.ratePct = p.pct; changed = true; }
  return changed;
}

/** A new goal, or none: the pace and the calories follow at once, and one undo takes back all of it. */
function setGoal(next: Goal | null, said: string): void {
  const s = ctx.get(), today = ctx.today();
  const before = { goal: s.goal, plan: s.plan ? structuredClone(s.plan) : null, profile: s.profile };
  const held = !!s.plan?.holdUntil && s.plan.holdUntil === afterSelection(s.goal);
  s.goal = next;
  // a stop made for the old date moves with it: until the new selection when that is near, otherwise it ends today
  if (s.plan && held) { const until = afterSelection(next); s.plan.holdUntil = until && addDays(until, -1 - STOP_WEEKS * 7) <= today ? until : today; }
  s.fuel.sig = '';
  freshFuel(); ctx.commit();
  if (!planAuto('asked')) ctx.render();
  const kcal = s.plan ? n0(s.plan.macros.kcal) : '';
  ctx.toast(kcal && before.plan && kcal !== n0(before.plan.macros.kcal) ? `${said} Caloriile trec la ${kcal} pe zi, în medie.` : said, () => {
    s.goal = before.goal; s.plan = before.plan; s.profile = before.profile;
    s.fuel.sig = '';
    freshFuel(); ctx.commit(); ctx.render();
  });
}

/** Before the plan's own handler changes phase: remember where the diet ended, so the band is centred there. */
export function goalAction(el: HTMLElement): boolean {
  const s = ctx.get();
  const d = el.dataset;
  if (d['hold'] != null && s.goal) { const w = parseNum(d['hold']); if (w > 0) s.goal.hold = w; return false; }
  if (d['goal'] === 'off') { setGoal(null, 'Ținta e ștearsă.'); return true; }
  return false;
}

export function goalBind() {
  const f = document.querySelector<HTMLFormElement>('#goalf');
  f?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const s = ctx.get(), plan = s.plan;
    if (!plan) return;
    const d = new FormData(f);
    const target = parseNum(d.get('kg'));
    const now = weightTrend(s.weights, trendAlpha(plan.phase)).at(-1)?.trend ?? latestKg();
    if (!(target > 40 && target < 250)) { ctx.toast('Scrie greutatea finală în kilograme.'); return; }
    if (target >= now) { ctx.toast(`Ținta trebuie să fie sub greutatea de acum (${kg(now)} kg).`); return; }
    const by = String(d.get('by') ?? '');
    if (by && (Date.parse(by) - Date.parse(ctx.today())) / 864e5 < 14) { ctx.toast('Alege o dată la cel puțin două săptămâni de azi.'); return; }
    const stopEarly = d.get('early') === 'on';
    const force = d.get('force') === 'on';
    // a new weight or a new date starts a new road from today's trend
    const fresh = !s.goal || s.goal.kg !== target || s.goal.by !== by || (s.goal.stopEarly !== false) !== stopEarly || (s.goal.force === true) !== force;
    const line = fresh || !s.goal?.line ? { date: ctx.today(), kg: Math.round(now * 10) / 10 } : s.goal.line;
    setGoal({ kg: target, by, from: s.goal?.from ?? Math.round(now * 10) / 10, ...(s.goal?.hold ? { hold: s.goal.hold } : {}), ...(by ? { line } : {}), stopEarly, ...(force ? { force } : {}) }, 'Ținta e salvată.');
  });
}

// ---- Blood tests -----------------------------------------------------------------------------------------------

const unitVal = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');
const STATUS = { low: 'sub interval', ok: 'în interval', high: 'peste interval' };

/** Where a value stands against its interval: the green part is the interval, the dot is the value. */
function labScale(v: number, lo: number | null | undefined, hi: number | null | undefined, text: (v: number) => string): string {
  if (lo == null && hi == null) return '';
  const span = lo != null && hi != null ? hi - lo : (hi ?? lo ?? 1);
  const from = lo != null ? Math.max(0, lo - span * 0.6) : 0, to = Math.max(hi != null ? hi + span * 0.6 : (lo ?? 0) * 2, from + 0.0001);
  const at = (x: number) => `${(Math.max(0.02, Math.min(0.98, (x - from) / (to - from))) * 100).toFixed(1)}%`;
  const start = lo != null ? at(lo) : '0%', end = hi != null ? at(hi) : '100%';
  return `<div class="scale" aria-hidden="true"><i class="ok" style="left:${start};width:calc(${end} - ${start})"></i><i class="at" style="left:${at(v)}"></i>${lo != null ? `<small style="left:${start}">${text(lo)}</small>` : ''}${hi != null ? `<small style="left:${end}">${text(hi)}</small>` : ''}</div>`;
}

export function labsHtml(back: string, head: string): string {
  const s = ctx.get();
  const groups = Object.keys(GROUP_NAME) as LabDef['group'][];
  const row = (l: LabDef) => {
    const h = history(s.labs, l.id);
    const last = h.at(-1), prev = h.at(-2);
    if (!last) return '';
    const st = labStatus(last);
    const diff = prev ? last.value - prev.value : null;
    const range = [last.lo ?? l.lo, last.hi ?? l.hi];
    const rangeTxt = range[0] != null && range[1] != null ? `${unitVal(range[0])}–${unitVal(range[1])}` : range[1] != null ? `sub ${unitVal(range[1])}` : range[0] != null ? `peste ${unitVal(range[0])}` : '';
    return `<details class="lab"><summary><span><b>${esc(l.name)}</b><small>${esc(shortDate(last.date))}${rangeTxt ? `, interval ${rangeTxt}` : ''}</small></span>
      <em class="${st}"><b>${unitVal(last.value)}</b> ${esc(l.unit)}<small>${STATUS[st]}${diff != null && diff !== 0 ? `, ${diff > 0 ? '+' : '−'}${unitVal(Math.abs(diff))}` : ''}</small></em></summary>
      ${labScale(last.value, range[0], range[1], unitVal)}<p class="hint">${esc(l.why)}</p>
      ${[...h].reverse().map((r) => `<div class="line"><span>${esc(shortDate(r.date))}</span><b>${unitVal(r.value)} ${esc(l.unit)}</b><button class="xs" data-lab-del="${r.id}" aria-label="Șterge rezultatul din ${esc(shortDate(r.date))}">${ic('close')}</button></div>`).join('')}</details>`;
  };
  const had = (l: LabDef) => s.labs.some((r) => r.marker === l.id);
  const hm = homa(s.labs);
  return `${back}${head}
  <details class="card" ${s.labs.length ? '' : 'open'}><summary><b>Adaugă un rezultat</b></summary><form id="labf">
    <label class="field">Analiza<select name="marker">${groups.map((g) => `<optgroup label="${GROUP_NAME[g]}">${LABS.filter((l) => l.group === g).map((l) => `<option value="${l.id}">${esc(l.name)} (${esc(l.unit)})</option>`).join('')}</optgroup>`).join('')}</select></label>
    <div class="grid2"><label class="field">Valoarea<input name="value" type="text" inputmode="decimal" required></label><label class="field">Data recoltării<input name="date" type="date" required value="${ctx.today()}" max="${ctx.today()}"></label></div>
    <details class="sub"><summary>Intervalul de pe buletin<small>opțional</small></summary><div class="grid2"><label class="field">Minim<input name="lo" type="text" inputmode="decimal"></label><label class="field">Maxim<input name="hi" type="text" inputmode="decimal"></label></div></details>
    <button class="primary wide">Salvează</button></form>
    <p class="hint">Verifică unitatea de pe buletin: unele laboratoare dau glicemia în mmol/L sau testosteronul în nmol/L. Intervalele de aici sunt orientative pentru bărbați adulți; cele de pe buletin au prioritate.</p></details>
  ${hm ? `<section class="card"><h2>HOMA-IR ${unitVal(hm.value)}</h2><p class="hint">Din glicemia și insulina pe nemâncate din ${esc(shortDate(hm.date))}. Peste aproximativ 2,5 sugerează rezistență la insulină; discută cifra cu medicul.</p></section>` : ''}
  ${groups.filter((g) => LABS.some((l) => l.group === g && had(l))).map((g) => `<section class="card"><h2>${GROUP_NAME[g]}</h2><div class="list">${LABS.filter((l) => l.group === g).map(row).join('')}</div></section>`).join('')}
  ${LABS.every(had) ? '' : `${sect(s.labs.length ? 'Ce mai poți adăuga' : 'Ce poți urmări')}<div class="folds">${groups.map((g) => { const rest = LABS.filter((l) => l.group === g && !had(l)); return rest.length ? `<details class="sub"><summary>${GROUP_NAME[g]}<small>${rest.length}</small></summary><ul class="labs-n">${rest.map((l) => `<li><b>${esc(l.name)}</b><small>${esc(l.why)}</small></li>`).join('')}</ul></details>` : ''; }).join('')}</div>`}
  <section class="card"><h2>Când le faci</h2><p>La început, apoi la 3–6 luni cât timp slăbești și iei semaglutidă. Dimineața, pe nemâncate, fără antrenament greu cu o zi înainte (urcă AST-ul și creatinina). Interpretarea rămâne la medic.</p></section>`;
}

export function labsAction(el: HTMLElement): boolean {
  const id = el.dataset['labDel'];
  if (!id) return false;
  const s = ctx.get();
  const before = s.labs;
  s.labs = s.labs.filter((r) => r.id !== id);
  ctx.commit(); ctx.render();
  ctx.toast('Rezultat șters.', () => { s.labs = before; ctx.commit(); ctx.render(); });
  return true;
}

export function labsBind() {
  const f = document.querySelector<HTMLFormElement>('#labf');
  f?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const s = ctx.get();
    const d = new FormData(f);
    const marker = String(d.get('marker')), def = labDef(marker);
    // „1.050” is a thousand and fifty for a marker counted in hundreds, and one for a marker counted in units
    const read = (def?.hi ?? def?.lo ?? 0) >= 100 ? parseAmount : parseNum;
    const value = read(d.get('value')), lo = read(d.get('lo')), hi = read(d.get('hi'));
    const typed = (k: string) => String(d.get(k) ?? '').trim() !== '';
    if (!def || !(value >= 0)) { ctx.toast('Scrie valoarea de pe buletin.'); return; }
    if ((typed('lo') && !(lo >= 0)) || (typed('hi') && !(hi >= 0)) || lo > hi) { ctx.toast('Verifică intervalul de pe buletin: două numere, întâi cel mai mic.'); return; }
    s.labs = [...s.labs, { id: crypto.randomUUID(), marker, date: String(d.get('date')), value, ...(typed('lo') ? { lo } : {}), ...(typed('hi') ? { hi } : {}) }];
    ctx.commit(); ctx.render(); ctx.toast(`${def.name}: salvat.`);
  });
}

// ---- Training supplement stack ---------------------------------------------------------------------------------

interface StackItem { ingredient: string; product: string; serving: string; mg: number; time: (t: string) => string; freq: string; notes: string; match: RegExp }

/** The evidence-backed four for strength, sprints and intervals (ISSN position stands). Information, not a prescription. */
const STACK: StackItem[] = [
  { ingredient: 'Creatină', product: 'Creatină monohidrat', serving: '5 g', mg: 5000, time: () => 'Cu o masă, oricând', freq: 'Zilnic', match: /creatin/i, notes: 'Zilnic, și în zilele libere. Efectul vine din saturarea mușchilor, nu din momentul prizei.' },
  { ingredient: 'Cafeină', product: 'Cafeină (sau cafea)', serving: '200 mg', mg: 200, time: (t) => `${minus(t, 45)}, cu 30–60 min înainte de antrenament`, freq: 'Zilele de antrenament greu', match: /cafein|caffein/i, notes: 'Studiile folosesc 3–6 mg/kg, dar efectul apare și de la doze mici. Începe cu 200 mg și nu trece de 400 mg pe zi, cu cafeaua inclusă. După ora 16 îți strică somnul: în zilele cu antrenament seara, sari peste ea.' },
  { ingredient: 'Beta-alanină', product: 'Beta-alanină', serving: '1,6 g de două ori', mg: 3200, time: () => 'Cu micul dejun și cu cina', freq: 'Zilnic', match: /beta.?alanin/i, notes: 'Ajută la eforturile de 1–4 minute (runde, intervale, 1.000 m). Furnicăturile sunt normale; dozele mici, cu masă, le reduc. Efectul apare după 4 săptămâni.' },
  { ingredient: 'Nitrați', product: 'Suc de sfeclă concentrat', serving: '70 ml (cam 6 mmol nitrați)', mg: 0, time: (t) => `${minus(t, 150)}, cu 2–3 ore înainte de antrenament`, freq: 'Zilele cu intervale sau sprint', match: /nitra|sfecl|beet/i, notes: 'Pentru eforturile repetate de intensitate mare. Fără apă de gură antiseptică în ziua respectivă: oprește efectul. Urina roșie e inofensivă.' },
];

export function stackCard(): string {
  const s = ctx.get();
  const t = trainingTime(ctx.today());
  const has = (x: StackItem) => s.supps.some((y) => x.match.test(`${y.ingredient} ${y.product}`));
  const missing = STACK.filter((x) => !has(x));
  return `<section>${sect('Pentru antrenament')}
    <p class="hint">Cele patru cu cele mai bune dovezi pentru forță, sprint și intervale, cu orele după antrenamentul de azi, la ${esc(t)}. Informație, nu prescripție: cu semaglutidă sau alt tratament, întreabă și medicul.</p>
    <ul class="notes">${STACK.map((x) => `<li><div class="ch"><h3>${esc(x.product)}</h3>${has(x) ? `<span class="hint">${ic('check')}Pe listă</span>` : `<button class="ghost" data-stack="${esc(x.ingredient)}">Adaugă</button>`}</div><p>${esc(x.serving)}. ${esc(x.time(t))}.</p><p class="hint">${esc(x.notes)}</p></li>`).join('')}</ul>
    ${missing.length > 1 ? `<button class="ghost wide" data-stack="*">Adaugă-le pe toate (${missing.length})</button>` : ''}</section>`;
}

export function stackAction(el: HTMLElement): boolean {
  const which = el.dataset['stack'];
  if (!which) return false;
  const s = ctx.get();
  const t = trainingTime(ctx.today());
  const before = [...s.supps];
  const add = STACK.filter((x) => (which === '*' || x.ingredient === which) && !s.supps.some((y) => x.match.test(`${y.ingredient} ${y.product}`)));
  const made: Supp[] = add.map((x) => ({ id: crypto.randomUUID(), product: x.product, brand: '', ingredient: x.ingredient, serving: x.serving, mgPerDay: x.mg, time: x.time(t), freq: x.freq, start: ctx.today(), notes: x.notes }));
  s.supps = [...s.supps, ...made];
  ctx.commit(); ctx.render();
  ctx.toast(made.length === 1 ? `${made[0]?.product ?? ''}: adăugat.` : `${made.length} suplimente adăugate.`, () => { s.supps = before; ctx.commit(); ctx.render(); });
  return true;
}
