/* Plan (2026-12-20, "Fat Loss Forever" only): the numbers and where they came from, the phases, the setup form,
   MyFitnessPal, the backup and the app's own settings. The weekly decisions are in weekly.ts. */
import { ctx, esc, n0, n1, nb, parseNum } from '../app.ts';
import { exactCarbs } from '../logic/carbs.ts';
import {
  ACTIVITY, bmrMuller, bmrRoza, buildPlan, cutSetup, dietBlocked, dietLength, fatShareOfLoss, fatTooLow, isBreakWeek, kcalFloor, lbmKg, macrosFor, nearestActivity,
  predictedMaintenance, shiftCarbsFat, targetFor, type Pace, type Phase, type Plan, type Profile, type Sex,
} from '../logic/calc.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { hasDamagedSave, parseBackup } from '../logic/store.ts';
import { exportFiles, isMfp, mergeMfp, readMfp } from '../logic/mfp.ts';
import { dayFuel, latestKg } from './state.ts';
import { banner } from './parts.ts';
import { accountHtml } from './account.ts';
import { currentPace } from './extra.ts';
import { dataMaintenance } from './weekly.ts';
import { LEVERS } from '../logic/evidence.ts';

declare const __BUILD__: string;

export const phaseName = (p: Phase) => ({ cut: 'Slăbire', maintain: 'Menținere', reverse: 'Reverse diet' }[p]);
const editing = { on: false };
export const isEditing = () => editing.on;

const latestWeight = () => {
  const s = ctx.get();
  const last = Object.keys(s.weights).sort().at(-1);
  return last ? s.weights[last]! : s.profile?.weightKg ?? 0;
};

function openingMode() {
  try { return localStorage.getItem('beast-nutrition:opening') || 'daily'; } catch { return 'daily'; }
}

const daysSince = (d: string, today: string) => Math.round((Date.parse(today) - Date.parse(d)) / 864e5);
const pct1 = (v: number) => v.toLocaleString('ro-RO', { maximumFractionDigits: 1 });

/** Ch. 6: how long the cut takes to the goal weight. The goal is a weight, the book's formula wants a body fat: the
 *  weight still to lose is split into fat and lean mass by the book's Table 1, which gives the body fat at the goal. */
function lengthLine(p: Profile, plan: Plan): string {
  const s = ctx.get();
  if (plan.phase !== 'cut' || !s.goal || s.goal.kg >= p.weightKg) return '';
  const lose = p.weightKg - s.goal.kg;
  const fatNow = p.weightKg * (p.bf / 100);
  const targetBf = ((fatNow - lose * fatShareOfLoss(p)) / s.goal.kg) * 100;
  const len = dietLength(p, targetBf, plan.ratePct);
  if (!len) return '';
  const weeks = plan.breaks ? Math.ceil((len.weeks * (plan.breaks.on + plan.breaks.off)) / plan.breaks.on) : len.weeks;
  return `<div class="line"><span>Până la ${n1(s.goal.kg)} kg, estimat</span><b>${weeks} săptămâni${plan.breaks ? ', cu pauze' : ''}</b></div>
    <p class="hint">${nb(n1(len.fatKg), 'kg')} grăsime din ${nb(n1(lose), 'kg')}, la ${pct1(plan.ratePct)}% pe săptămână; grăsimea ar ajunge la ~${pct1(targetBf)}%. În realitate durează mai mult: viața se mai pune în cale.</p>`;
}

export function planHtml() {
  const s = ctx.get();
  const plan = s.plan!, p = s.profile!;
  const today = ctx.today();
  const m = plan.macros;
  const fromData = dataMaintenance();
  const lbm = lbmKg(p);
  const blocked = plan.phase === 'cut' ? dietBlocked(p, plan.maintenance) : null;
  const floor = kcalFloor(p.sex);
  const week = Array.from({ length: 7 }, (_, i) => targetFor(plan, addDays(mondayOf(today), i)).kcal);
  const backup = s.backedUp ? `Ultimul backup: acum ${daysSince(s.backedUp, today)} zile.` : 'Niciun backup până acum.';
  return `${banner('settings', 'Plan', phaseName(plan.phase))}
  <section class="card">
    <div class="stats"><div><b>${n0(m.kcal)}</b><span>kcal pe zi</span></div><div><b>${m.p}</b><span>g proteine</span></div><div><b>${exactCarbs(m)}</b><span>g carbo</span></div><div><b>${m.f}</b><span>g grăsimi</span></div></div>
    <div class="line"><span>Mențineri folosite</span><b>${nb(n0(plan.maintenance), 'kcal')}</b></div>
    ${fromData ? `<div class="line"><span>Mențineri din datele tale</span><b>${nb(n0(fromData), 'kcal')}</b></div>` : ''}
    <div class="line"><span>Metabolism bazal: Müller · Roza</span><b>${n0(bmrMuller(p))} · ${nb(n0(bmrRoza(p)), 'kcal')}</b></div>
    <div class="line"><span>Necesar prezis (Müller × ${String(p.activity).replace('.', ',')})</span><b>${nb(n0(predictedMaintenance(p)), 'kcal')}</b></div>
    <div class="line"><span>Masă slabă, estimată</span><b>${nb(n0(lbm), 'kg')}</b></div>
    <div class="line"><span>Fibre</span><b>${Math.round(m.kcal / 100)}–${nb(Math.round((m.kcal / 1000) * 15), 'g')}</b></div>
    ${plan.phase === 'cut' ? `<div class="line"><span>Ritm țintă</span><b>${pct1(plan.ratePct)}% pe săptămână</b></div>` : ''}
    ${plan.breaks ? `<div class="line"><span>Pauze de dietă</span><b>${plan.breaks.on} săpt. deficit, ${plan.breaks.off} la mențineri</b></div>` : ''}
    ${lengthLine(p, plan)}
    ${s.rebuilt ? `<p class="coach">Planul a fost refăcut pe ${esc(new Date(`${s.rebuilt}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' }))} după <i>Fat Loss Forever</i>. Dacă știi din experiență caloriile la care stai pe loc, scrie-le în formular: cartea le preferă oricărei formule.</p>` : ''}
    ${blocked ? `<p class="warn">${esc(blocked)} Cartea recomandă întâi un reverse diet.</p>` : ''}
    ${plan.phase === 'cut' && cutSetup(p, plan.maintenance, plan.ratePct).floored ? `<p class="warn">Ținta a ajuns la limita minimă a aplicației: ritmul de ${pct1(plan.ratePct)}% e prea mare pentru menținerile de ${nb(n0(plan.maintenance), 'kcal')}. Alege un ritm mai mic sau corectează menținerile.</p>` : ''}
    ${plan.phase === 'cut' && m.kcal < floor ? `<p class="warn">Ținta de ${nb(n0(m.kcal), 'kcal')} e sub limita minimă a aplicației, de ${nb(n0(floor), 'kcal')}. Ia în calcul o pauză de dietă sau reverse.</p>` : ''}
    ${plan.highDays.length && Math.min(...week) < floor ? '<p class="warn">Zilele cu calorii mici coboară sub limita minimă a aplicației. Alege o singură zi mare sau un ritm mai mic.</p>' : ''}
    ${fatTooLow(m) ? `<p class="warn">Grăsimile dau ${pct1(((m.f * 9) / m.kcal) * 100)}% din calorii. Sub 20%, cartea spune că testosteronul poate scădea: alege o împărțire 60/40 sau un ritm mai mic.</p>` : ''}
    ${plan.phase === 'cut' && isBreakWeek(plan, today) ? '<p class="coach">Săptămâna asta e pauză: mănânci la mențineri, cu proteina din afara deficitului.</p>' : ''}
    ${plan.phase === 'cut' && !plan.breaks ? '<p class="hint">Cartea: nu mai mult de 4 săptămâni de deficit fără o pauză de 1–2 săptămâni la mențineri.</p>' : ''}
    <button class="ghost wide" data-edit>Schimbă datele și planul</button></section>
  <section class="card"><h2>Faza următoare</h2><p class="hint">Dieta nu se termină, se schimbă faza. Menținerea pornește de la menținerile măsurate; reverse pornește de la caloriile de acum și urcă în fiecare săptămână cât timp greutatea rămâne în limită.</p>
    <div class="seg">${(['cut', 'maintain', 'reverse'] satisfies Phase[]).filter((x) => x !== plan.phase).map((x) => `<button data-phase="${x}">${phaseName(x)}</button>`).join('')}</div></section>
  ${plan.adjustments.length ? `<details class="card"><summary><b>Ajustări</b> <span class="hint">${plan.adjustments.length}</span></summary>${[...plan.adjustments].reverse().map((a) => `<div class="line"><span>${esc(new Date(`${a.date}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' }))}, ${esc(a.note)}</span><b>${a.pct > 0 ? '+' : ''}${String(a.pct).replace('.', ',')}%</b><em>${nb(n0(a.to), 'kcal')}</em></div>`).join('')}</details>` : ''}
  ${accountHtml()}
  ${mfpHtml(fromData)}
  <section class="card"><h2>Datele tale</h2><p class="hint">Fără cont, totul stă doar pe acest telefon. ${backup}</p>
    ${hasDamagedSave() ? '<p class="warn">Un salvat deteriorat a fost pus deoparte. Încarcă un backup dacă lipsesc date.</p>' : ''}
    <div class="btns"><button class="${s.backedUp && daysSince(s.backedUp, today) < 14 ? 'ghost' : 'primary'}" data-export>Descarcă backup</button><label class="ghost file">Încarcă backup<input type="file" id="imp" accept="application/json"></label></div></section>
  <section class="card"><h2>Intro la pornire</h2><p class="hint">Zilnic înseamnă doar la prima deschidere din zi.</p><div class="seg small">${[['daily', 'Zilnic'], ['full', 'Mereu'], ['short', 'Scurt'], ['off', 'Oprit']].map(([v, l]) => `<button data-opening="${v}" class="${openingMode() === v ? 'on' : ''}">${l}</button>`).join('')}</div></section>
  <details class="card"><summary><b>Ce contează cel mai mult</b> <span class="hint">după dovezi, 2026</span></summary>
    ${LEVERS.map((l, i) => `<div class="line"><span><b>${i + 1}. ${l.name}</b><small>${l.effect}</small></span><em>${l.certainty}</em></div>`).join('')}
    <p class="hint">Peste toate stau medicamentele cu incretine (semaglutidă, tirzepatidă), doar cu medicul: vezi Peptide → Semaglutidă. Raportul carbohidrați/grăsimi aproape nu contează: în studiul DIETFITS, 609 oameni, diferența între low-carb și low-fat a fost 0,7 kg într-un an, iar între oameni din același grup, de la −30 la +10 kg. Contează să-l poți ține.</p></details>
  <section class="card src"><h2>Surse</h2><p>Metoda: <i>Fat Loss Forever</i>, Layne Norton și Peter Baker. Caloriile, proteina, împărțirea carbohidrați/grăsimi, fibrele, ritmul, pauzele, zilele cu calorii mari, check-in-ul săptămânal, reverse diet și suplimentele vin din carte. Aplicația nu este afiliată autorilor.</p>
    <p>Somnul, pașii, talia față de înălțime, masa liberă planificată, limita de cafeină, ziua HIGH la mențineri și suplimentele din tabul „Din studii” vin din analiza dovezilor din decembrie 2026 (Hall 2015 și 2019, DIETFITS, Nedeltcheva 2010, Careau 2021, Tsang 2025, poziția ISSN 2026 și meta-analizele citate acolo).</p>
    <p>Alimente: USDA FoodData Central (domeniu public). Produse de marcă: USDA și Open Food Facts (ODbL). Meniul Splendid Chicken: declarația nutrițională SC Danadi SRL. Dabo Doner: declarațiile de pe dabodoner.ro. Brutăria Lidl: etichetele din magazin, preluate de eatntrack.ro.</p>
    <p>Limita minimă de calorii (1.200 sau 1.500 kcal) e o protecție a aplicației. Nu înlocuiește un medic sau un dietetician.</p>
    <p>Versiunea ${esc(__BUILD__)}. Aplicația se actualizează singură când o deschizi cu internet; dacă vezi totuși ceva vechi, apasă mai jos. Datele tale rămân.</p>
    <button class="ghost wide" data-force-update>Actualizează acum</button></section>`;
}

const dayLong = (d: string) => { const w = new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { weekday: 'long' }); return w.charAt(0).toUpperCase() + w.slice(1); };

/** This week's targets, one line per day, as MyFitnessPal Premium's goals by day take them. */
function mfpWeek(): { date: string; line: string; kcal: number; p: number; c: number; f: number }[] {
  const mon = mondayOf(ctx.today());
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(mon, i);
    const t = dayFuel(date);
    return { date, kcal: t.kcal, p: t.p, c: t.c, f: t.f, line: `${dayLong(date)}: ${Math.round(t.kcal)} kcal, proteine ${t.p} g, carbohidrați ${t.c} g, grăsimi ${t.f} g` };
  });
}

/** MyFitnessPal both ways (logic/mfp.ts): the targets to type in, and the export brought back. */
function mfpHtml(fromData: number | null) {
  const s = ctx.get();
  const plan = s.plan!;
  const week = mfpWeek();
  const imported = Object.keys(s.days).filter((d) => s.days[d]!.some((m) => m.some(isMfp))).sort();
  const last = imported.at(-1);
  const useData = fromData && Math.abs(fromData - plan.maintenance) >= 50;
  return `<section class="card"><h2>MyFitnessPal</h2>
    <p class="hint">Țintele săptămânii pentru Obiective în MyFitnessPal Premium, unde le setezi pe zile, în grame. Le actualizezi lunea sau când se schimbă planul.</p>
    ${week.map((x) => `<div class="line"><span>${esc(dayLong(x.date))}</span><b>${nb(n0(x.kcal), 'kcal')} · P ${x.p} · C ${x.c} · G ${x.f}</b></div>`).join('')}
    <div class="btns"><button class="ghost" data-mfp-copy>Copiază țintele</button></div>
    <h3>Ce mănânci în MyFitnessPal</h3>
    <p class="hint">În MyFitnessPal Premium: Reports → Export Data sau Export în ecranele Progress și Nutrition. Primești pe e-mail un ZIP; îl încarci aici întreg sau alegi fișierele CSV din el. Mesele intră în jurnal, iar cântăririle la greutate. Un import nou înlocuiește doar ce a pus importul de dinainte.</p>
    <div class="btns"><label class="primary file">Încarcă exportul<input type="file" id="mfp" accept=".zip,.csv,application/zip,text/csv" multiple></label></div>
    ${last ? `<div class="line"><span>Zile aduse din MyFitnessPal</span><b>${imported.length}, ultima ${esc(new Date(`${last}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' }))}</b></div>` : ''}
    <p class="hint">După trei săptămâni cu mâncare și cântăriri, aplicația îți calculează menținerile din datele tale (cartea, capitolul 11).</p>
    ${useData ? `<div class="line"><span>Mențineri din datele tale</span><b>${nb(n0(fromData), 'kcal')}</b></div><div class="btns"><button class="primary" data-mfp-use>Folosește-le pentru plan</button></div>` : ''}
  </section>`;
}

/** Rebuilds the plan on the maintenance the user's own data shows, keeping the phase and its settings. */
function useDataMaintenance() {
  const s = ctx.get();
  const fromData = dataMaintenance();
  if (!fromData) return;
  const before = { profile: s.profile, plan: s.plan };
  const profile = { ...s.profile!, weightKg: latestWeight() };
  s.profile = profile;
  s.plan = keepAdjustments(buildPlan(profile, { ...s.plan!, maintenance: fromData, adjustments: s.plan!.adjustments }));
  ctx.commit(); ctx.render();
  ctx.toast(`Menținerile tale: ${n0(fromData)} kcal. Țintele s-au recalculat.`, () => { s.profile = before.profile; s.plan = before.plan; ctx.commit(); ctx.render(); });
}

/** A picked export (the ZIP from the e-mail, or its CSV files) into the journal and the weights; undo puts them back. */
export async function importMfp(files: File[]) {
  const s = ctx.get();
  try {
    const data = readMfp(await exportFiles(files), latestWeight());
    if (!data.read) { ctx.toast('Nu găsesc datele MyFitnessPal. Alege ZIP-ul din e-mail sau fișierele CSV din el.'); return; }
    const before = JSON.stringify({ days: s.days, weights: s.weights });
    const r = mergeMfp(s, data);
    ctx.commit(); ctx.render();
    ctx.toast(`Din MyFitnessPal: ${r.days} zile de mâncare, ${r.weighIns} cântăriri.`, () => { const b: { days: typeof s.days; weights: typeof s.weights } = JSON.parse(before); s.days = b.days; s.weights = b.weights; ctx.commit(); ctx.render(); });
  } catch (e) {
    ctx.toast(e instanceof Error && /ZIP/.test(e.message) ? e.message : 'Fișierul nu a putut fi citit. Dezarhivează ZIP-ul și alege fișierele CSV.');
  }
}

const SHARES: [number, string][] = [[0.7, '70 și 30 (grăsimi puține, limita din carte)'], [0.6, '60 și 40'], [0.55, '55 și 45'], [0.5, '50 și 50']];

export function setupHtml() {
  const s = ctx.get();
  const p = s.profile, pl = s.plan;
  const opt = (v: unknown, cur: unknown) => (v === cur ? 'selected' : '');
  const gp = currentPace();
  return `<div class="setup"><span class="wolf" aria-hidden="true"></span><h1>NUTRIX</h1><p class="sub">Calculăm punctul de start după <i>Fat Loss Forever</i>. Îl corectează apoi cântarul și check-in-ul săptămânal.</p>
  <form id="sf">
    <div class="grid2"><label class="field">Sex<select name="sex"><option value="m" ${opt('m', p?.sex)}>Bărbat</option><option value="f" ${opt('f', p?.sex)}>Femeie</option></select></label>
    <label class="field">Vârstă<input name="age" type="number" inputmode="numeric" min="14" max="90" required value="${p?.age ?? ''}"></label>
    <label class="field">Înălțime, cm<input name="heightCm" type="number" inputmode="numeric" min="120" max="230" required value="${p?.heightCm ?? ''}"></label>
    <label class="field">Greutate, kg<input name="weightKg" type="text" inputmode="decimal" required value="${p ? n1(latestWeight()) : ''}"></label></div>
    <label class="field">Grăsime corporală, %. O estimare e suficientă.<input name="bf" type="text" inputmode="decimal" required value="${p?.bf != null ? String(p.bf).replace('.', ',') : ''}"></label>
    <label class="field">Activitate<select name="activity">${ACTIVITY.map(([v, l]) => `<option value="${v}" ${opt(v, nearestActivity(p?.activity ?? 1.55))}>${l}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" name="lifts" ${p?.lifts === false ? '' : 'checked'}> Fac antrenament cu greutăți, minimum 2 ore pe săptămână</label>
    <label class="field">Faza<select name="phase" id="ph"><option value="cut" ${opt('cut', pl?.phase)}>Slăbire</option><option value="maintain" ${opt('maintain', pl?.phase)}>Menținere</option><option value="reverse" ${opt('reverse', pl?.phase)}>Reverse diet</option></select></label>
    <label class="field">Calorii de menținere știute din experiență, opțional<input name="maint" type="text" inputmode="numeric" value="${pl?.maintenance ?? ''}" placeholder="gol = calculate"></label>
    <p class="hint">Cartea preferă caloriile la care greutatea ta chiar stă pe loc oricărei formule. Gol, le calculăm din metabolismul bazal (Müller) × activitate.</p>
    <div id="cutbox">
      <label class="field">Ritm pe săptămână<select name="rate">${gp ? `<option value="${gp.pct}" ${opt(gp.pct, pl?.ratePct)}>După ținta finală: ${String(gp.pct).replace('.', ',')}%, ca să prinzi data</option>` : ''}${[...new Set([0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, ...(pl && pl.ratePct !== gp?.pct ? [pl.ratePct] : [])])].sort((a, b) => a - b).map((r) => `<option value="${r}" ${opt(r, pl?.ratePct ?? 0.6)}>${String(r).replace('.', ',')}% din greutate${r === 1 ? ' (maxim)' : ''}</option>`).join('')}</select></label>
      <label class="field">Pauze de dietă<select name="breaks"><option value="">Fără pauze planificate</option>${[[2, 1], [2, 2], [3, 1], [4, 1], [4, 2]].map(([a, b]) => `<option value="${a}+${b}" ${pl?.breaks?.on === a && pl.breaks.off === b ? 'selected' : ''}>${a} săptămâni deficit + ${b} la mențineri</option>`).join('')}</select></label>
      <label class="field">Zile cu calorii mari<select name="high"><option value="">Fără, aceleași calorii zilnic</option><option value="5" ${pl?.highDays.length === 1 ? 'selected' : ''}>Una: sâmbătă</option><option value="5,6" ${pl?.highDays.length === 2 ? 'selected' : ''}>Două: sâmbătă și duminică</option></select></label>
    </div>
    <div id="revbox"><label class="field">Ritm reverse<select name="pace"><option value="c" ${opt('c', pl?.pace)}>Conservator: 2–5% pe săptămână</option><option value="m" ${opt('m', pl?.pace ?? 'm')}>Moderat: 5–8%</option><option value="a" ${opt('a', pl?.pace)}>Agresiv: peste 8%</option></select></label></div>
    <label class="field">Calorii rămase după proteine: carbohidrați și grăsimi<select name="share">${SHARES.map(([v, l]) => `<option value="${v}" ${opt(v, pl?.carbShare ?? 0.7)}>${l}</option>`).join('')}</select></label>
    <div id="pv" class="preview big"></div>
    <button class="primary wide">${pl ? 'Salvează planul' : 'Creează planul'}</button>
    ${pl ? '<button type="button" class="ghost wide" data-cancel>Renunță</button>' : ''}
  </form></div>`;
}

/** A re-saved profile keeps the steps already applied: they came from the scale, not from the form. */
function keepAdjustments(plan: Plan): Plan {
  return { ...plan, macros: plan.adjustments.reduce((m, a) => shiftCarbsFat(m, a.pct), plan.macros) };
}

const isPhase = (v: unknown): v is Phase => v === 'cut' || v === 'maintain' || v === 'reverse';
const isSex = (v: unknown): v is Sex => v === 'm' || v === 'f';
const isPace = (v: unknown): v is Pace => v === 'c' || v === 'm' || v === 'a';

function readSetup(form: HTMLFormElement) {
  const s = ctx.get();
  const d = new FormData(form);
  const n = (k: string) => parseNum(d.get(k));
  const ph = d.get('phase'), sx = d.get('sex'), pc = d.get('pace');
  const phase: Phase = isPhase(ph) ? ph : 'cut';
  const profile: Profile = { sex: isSex(sx) ? sx : 'm', age: n('age'), heightCm: n('heightCm'), weightKg: n('weightKg'), bf: n('bf'), activity: n('activity'), lifts: d.get('lifts') === 'on' };
  const b = String(d.get('breaks') ?? '');
  const h = String(d.get('high') ?? '');
  const maintenance = n('maint') || predictedMaintenance(profile);
  const plan = buildPlan(profile, {
    phase, startDate: s.plan?.startDate && s.plan.phase === phase ? s.plan.startDate : ctx.today(),
    ratePct: n('rate'), carbShare: n('share'), maintenance,
    highDays: h ? h.split(',').map(Number) : [], breaks: b ? { on: Number(b[0]), off: Number(b[2]) } : null, pace: isPace(pc) ? pc : 'm',
    adjustments: s.plan?.phase === phase ? s.plan.adjustments : [],
  });
  return { profile, plan: keepAdjustments(plan) };
}

const valid = (form: HTMLFormElement) => {
  const d = new FormData(form);
  const kg = parseNum(d.get('weightKg')), bf = parseNum(d.get('bf'));
  return form.checkValidity() && kg >= 35 && kg <= 300 && bf >= 5 && bf <= 60;
};

export function setupBind() {
  const form = document.querySelector<HTMLFormElement>('#sf');
  if (!form) return;
  const paint = () => {
    const ph = form.querySelector<HTMLSelectElement>('#ph')?.value;
    const cut = form.querySelector<HTMLElement>('#cutbox'), rev = form.querySelector<HTMLElement>('#revbox');
    if (cut) cut.hidden = ph !== 'cut';
    if (rev) rev.hidden = ph !== 'reverse';
    const box = form.querySelector<HTMLElement>('#pv');
    if (!box) return;
    if (!valid(form)) { box.innerHTML = 'Completează datele ca să vezi cifrele.'; return; }
    const { profile, plan } = readSetup(form);
    const m = plan.macros;
    const setup = cutSetup(profile, plan.maintenance, plan.ratePct);
    const block = ph === 'cut' ? dietBlocked(profile, plan.maintenance) : null;
    box.innerHTML = `<b>${n0(m.kcal)}</b><span>kcal</span><span>${nb(m.p, 'g')} proteine</span><span>${nb(exactCarbs(m), 'g')} carbo</span><span>${nb(m.f, 'g')} grăsimi</span>
      <p>Mențineri: ${nb(n0(plan.maintenance), 'kcal')}${ph === 'cut' ? `, deficit ${nb(n0(setup.deficit), 'kcal')} pe zi, −${nb(setup.weeklyKg.toLocaleString('ro-RO', { maximumFractionDigits: 2 }), 'kg')} pe săptămână` : ''}${plan.adjustments.length ? `, cu ${plan.adjustments.length} ajustări păstrate` : ''}.</p>
      ${setup.floored && ph === 'cut' ? '<p class="warn">Ritmul cerut ar coborî sub limita minimă de calorii, așa că ținta a fost ridicată. Alege un ritm mai mic.</p>' : ''}
      ${fatTooLow(m) ? '<p class="warn">Grăsimile ar fi sub 20% din calorii; cartea spune că testosteronul poate scădea. Alege 60/40.</p>' : ''}
      ${block ? `<p class="warn">${esc(block)} Cartea recomandă întâi un reverse diet.</p>` : ''}`;
  };
  form.addEventListener('input', paint);
  paint();
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (!valid(form)) { ctx.toast('Verifică greutatea și grăsimea corporală.'); return; }
    const s = ctx.get();
    const { profile, plan } = readSetup(form);
    s.profile = profile; s.plan = plan;
    delete s.rebuilt;
    if (!s.weights[ctx.today()]) s.weights[ctx.today()] = profile.weightKg;
    s.fuel.sig = '';
    editing.on = false; ctx.commit(); ctx.render();
    void navigator.storage?.persist?.();
  });
}

/** Ch. 11: a phase starts from the maintenance the data shows; reverse climbs from where the diet stopped. */
function changePhase(phase: Phase) {
  const s = ctx.get();
  const old = s.plan!;
  const profile = { ...s.profile!, weightKg: latestKg() };
  const before = { profile: s.profile, plan: s.plan };
  const maintenance = dataMaintenance() ?? old.maintenance;
  const built = buildPlan(profile, { ...old, phase, startDate: ctx.today(), maintenance, breaks: phase === 'cut' ? old.breaks ?? { on: 4, off: 1 } : old.breaks, adjustments: [] });
  s.profile = profile;
  s.plan = phase === 'reverse' && old.phase === 'cut' ? { ...built, macros: macrosFor(Math.min(old.macros.kcal, built.macros.kcal), built.macros.p, old.carbShare) } : built;
  s.fuel.sig = '';
  ctx.commit(); ctx.render();
  ctx.toast(`Faza nouă: ${phaseName(phase)}.`, () => { s.profile = before.profile; s.plan = before.plan; ctx.commit(); ctx.render(); });
}

export function planAction(el: HTMLElement): boolean {
  const s = ctx.get();
  const d = el.dataset;
  if (isPhase(d['phase'])) { changePhase(d['phase']); return true; }
  if (d['mfpUse'] != null) { useDataMaintenance(); return true; }
  if (d['mfpCopy'] != null) {
    const text = mfpWeek().map((x) => x.line).join('\n');
    navigator.clipboard?.writeText(text).then(() => ctx.toast('Țintele săptămânii sunt copiate.'), () => ctx.toast('Copierea nu a mers; le găsești pe ecran.'));
    return true;
  }
  if (d['opening']) { try { localStorage.setItem('beast-nutrition:opening', d['opening']); } catch { /* storage blocked: the intro stays as it was */ } ctx.render(); return true; }
  if (d['edit'] != null) { editing.on = true; ctx.render(); scrollTo(0, 0); return true; }
  if (d['cancel'] != null) { editing.on = false; ctx.render(); return true; }
  if (d['export'] != null) {
    s.backedUp = ctx.today(); ctx.commit();
    const url = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `beast-nutrition-${ctx.today()}.json`; a.click();
    // Safari reads the file after the click returns: revoked at once, the backup came out empty or not at all
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    ctx.render();
    return true;
  }
  return false;
}

export function importBackup(text: string, replace: (next: ReturnType<typeof parseBackup>) => void) {
  try { replace(parseBackup(text)); ctx.commit(); ctx.render(); ctx.toast('Backup încărcat.'); } catch (e) { ctx.toast(e instanceof Error ? e.message : 'Fișier invalid.'); }
}
