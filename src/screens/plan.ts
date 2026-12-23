/* Plan (2026-12-20): the numbers and where they came from, the phase the app is in and why, the setup form,
   MyFitnessPal, the backup and the app's own settings. The app runs the plan by itself (weekly.ts); the form only
   asks for the body. */
import { ctx, esc, n0, n1, nb, parseNum } from '../app.ts';
import { exactCarbs } from '../logic/carbs.ts';
import {
  ACTIVITY, activityFactor, bmrMifflin, buildPlan, cutSetup, fiberFor, fatTooLow, GAIN, highFat, isGain, PROTEIN_G_KG, refeedKcal, isBreakWeek, kcalFloor, lbmKg, nearestActivity,
  planName, predictedMaintenance, shiftCarbsFat, surplusOf, type Gain, type Phase, type Plan, type Profile, type RefeedCount, type Sex,
} from '../logic/calc.ts';
import { AUTO_BREAKS, autoRate, estimateBf, leanEnough, REFEED_AFTER_WEEKS } from '../logic/auto.ts';
import { hasDamagedSave, parseBackup } from '../logic/store.ts';
import { addDays, mondayOf } from '../logic/review.ts';
import { exportFiles, isMfp, mergeMfp, readMfp } from '../logic/mfp.ts';
import { dayFuel, freshFuel, latestKg } from './state.ts';
import { banner } from './parts.ts';
import { accountHtml } from './account.ts';
import { currentPace } from './extra.ts';
import { dataMaintenance, planAuto } from './weekly.ts';
import { trendNow } from './show.ts';
import { bookCard } from './book.ts';
import { LEVERS } from '../logic/evidence.ts';
import { CHEAP_CARBS, CHEAP_PROTEIN, FOOD_RULES, NITRATE_FOODS, nitrateGrams, NITRATE_MG } from '../logic/foodsci.ts';

declare const __BUILD__: string;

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
const pct1 = (v: number) => v.toLocaleString('ro-RO', { maximumFractionDigits: 2 });
const dateRo = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' });

/** Why the app is in this phase, at this rate, with these breaks: the user does not choose them any more. */
function autoLines(p: Profile, plan: Plan): string {
  const today = ctx.today();
  const bf = plan.origin ? estimateBf(plan.origin, latestKg()) : p.bf;
  const goal = currentPace();
  const phase = plan.phase === 'cut'
    ? (isBreakWeek(plan, today) ? 'Săptămâna asta e pauză de dietă: mănânci la mențineri, cu proteina din afara deficitului.' : 'Ești în deficit. Aplicația te scoate singură la mențineri când ajungi la țintă, înaintea selecției sau când deficitul ajunge la limita minimă.')
    : plan.holdUntil ? `Pauză lungă la mențineri până pe ${esc(dateRo(plan.holdUntil))}: deficitul ajunsese la limita minimă. Apoi slăbirea reîncepe singură, de la menținerile măsurate.`
    : plan.gain ? `Ai ales ${GAIN[plan.gain].name.toLowerCase()}. ${GAIN[plan.gain].month ? 'Ritmul se judecă pe patru săptămâni, iar ajustările de ±5% vin singure.' : 'Greutatea trebuie să stea pe loc: dacă pleacă în sus sau în jos, ajustările de ±5% vin singure.'}`
    : 'Ești la mențineri. Greutatea e ținută într-o bandă de ±1,5 kg; ajustările de ±5% vin singure.';
  return `<div class="line"><span>Grăsime estimată acum</span><b>${pct1(bf)}%</b></div>
    ${plan.phase === 'cut' ? `<div class="line"><span>Ritm ales de aplicație</span><b>${pct1(plan.ratePct)}% pe săptămână</b></div>
    <p class="hint">${goal ? 'Din data țintei finale, cel mult 1% pe săptămână.' : `Din grăsimea corporală: 1% cât e multă de pierdut, 0,75% la mijloc, 0,5% spre final, ca să păstrezi mușchii. Se schimbă singur pe măsură ce slăbești (acum ar fi ${pct1(autoRate(p.sex, bf))}%).`}</p>
    ${refeedLines(p, plan)}` : ''}
    <p class="coach">${phase}</p>`;
}

/** Table 14.3: how many refeeds, which days, and what they cost the other days. */
function refeedLines(p: Profile, plan: Plan): string {
  const n = plan.refeeds ?? 0;
  if (plan.breaks) return `<div class="line"><span>Pauze de dietă</span><b>la ${plan.breaks.on} săptămâni, una la mențineri</b></div>`;
  const pick = `<div class="seg small refd" role="group" aria-label="Zile de refeed pe săptămână">${REFEEDS.map(([k, l]) => `<button data-refeed="${k}" class="${k === (plan.refeedPick == null ? 'auto' : String(plan.refeedPick)) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (!n) return `<div class="line"><span>Zile de refeed</span><b>${plan.refeedPick === 0 ? 'fără, alese de tine' : 'încă niciuna'}</b></div>${pick}
    <p class="hint">${plan.refeedPick === 0 ? 'Aceleași calorii în fiecare zi. Pentru unii merge mai bine așa.' : `Prima vine singură după ${REFEED_AFTER_WEEKS} săptămâni de deficit, sau mai devreme dacă în check-in foamea, energia sau dispoziția sunt la 3 din 10 sau mai jos. Când ești slab, vin două.`}</p>`;
  const r = refeedKcal(plan.macros.kcal, plan.maintenance, n, kcalFloor(p.sex));
  return `<div class="line"><span>Zile de refeed${plan.refeedPick == null ? '' : ', alese de tine'}</span><b>${n === 1 ? 'duminica' : 'sâmbăta și duminica'}, ${nb(n0(r.on), 'kcal')}</b></div>
    <div class="line"><span>Celelalte zile</span><b>${nb(n0(r.off), 'kcal')}</b></div>${pick}
    <p class="hint">Media săptămânii rămâne ${nb(n0(plan.macros.kcal), 'kcal')}: în zilele de refeed cresc doar carbohidrații, proteina și grăsimile stau la fel.</p>`;
}

const REFEEDS: [string, string][] = [['auto', 'Automat'], ['0', 'Fără'], ['1', 'Una'], ['2', 'Două']];
const DIRECTIONS: [string, string][] = [['auto', 'Automat'], ...(['recomp', 'lean', 'bulk'] as const).map((g): [string, string] => [g, GAIN[g].name])];
/** Body fat from which a surplus is questioned: there is still fat to lose first. */
const MUCH_FAT: Record<Sex, number> = { m: 20, f: 30 };

/** Cut, recomp or bulk (ch. 3 and Table 14.2). The app runs the cut and the maintenance; the others are the user's choice. */
function directionCard(p: Profile, plan: Plan): string {
  const kg = latestKg();
  const bf = plan.origin ? estimateBf(plan.origin, kg) : p.bf;
  const g = plan.gain ? GAIN[plan.gain] : null;
  const range = (from: number, to: number) => `${n0(plan.maintenance * (1 + from))}–${n0(plan.maintenance * (1 + to))} kcal`;
  const text = !g ? 'Aplicația alege: slăbire cu 10–20% sub mențineri până la ținta ta, apoi menținere.'
    : !g.month ? 'Calorii la menținere și multe proteine: greutatea stă, compoziția se schimbă. E realistă mai ales la început și când ai multă grăsime de dat jos.'
    : `Surplus de ${plan.gain === 'lean' ? '5–10%, adică ' + range(0.05, 0.1) : '10–20%, adică ' + range(0.1, 0.2)}. Greutatea ar trebui să urce cu ${pct1(g.month[0])}–${pct1(g.month[1])}% pe lună, adică ${pct1((kg * g.month[0]) / 100)}–${pct1((kg * g.month[1]) / 100)} kg.`;
  const warn = g?.month && bf >= MUCH_FAT[p.sex] ? `<p class="warn">Ai în jur de ${pct1(bf)}% grăsime. Un surplus acum pune și grăsime peste cea pe care o vei da jos după; slăbirea sau recompoziția sunt drumul mai scurt.</p>` : '';
  return `<section class="card dir"><h2>Direcția</h2><div class="seg small dirs">${DIRECTIONS.map(([k, l]) => `<button data-dir="${k}" class="${k === (plan.gain ?? 'auto') ? 'on' : ''}" aria-pressed="${k === (plan.gain ?? 'auto')}">${l}</button>`).join('')}</div>
    <p class="hint">${text}</p>${warn}</section>`;
}

/** A new direction starts a new plan from today, on the maintenance the data shows. */
function setDirection(gain: Gain | undefined): void {
  const s = ctx.get();
  const old = s.plan, who = s.profile;
  if (!old || !who || old.gain === gain) return;
  const today = ctx.today(), kg = latestKg();
  const bf = old.origin ? estimateBf(old.origin, kg) : who.bf;
  const profile: Profile = { ...who, weightKg: kg, bf };
  const trend = trendNow() ?? kg;
  const lean = leanEnough(profile.sex, bf) || (s.goal != null && trend <= s.goal.kg);
  const phase: Phase = gain || lean ? 'maintain' : 'cut';
  const before = { plan: structuredClone(old), profile: who, goal: s.goal ? { ...s.goal } : null };
  const known = dataMaintenance();
  s.plan = buildPlan(profile, {
    phase, startDate: today, ratePct: currentPace()?.pct ?? autoRate(profile.sex, bf), maintenance: known ?? old.maintenance, breaks: AUTO_BREAKS, goalKg: s.goal?.kg,
    ...(gain ? { gain } : {}), ...(old.refeedPick == null ? {} : { refeedPick: old.refeedPick }), ...(known ? { measured: today } : old.measured ? { measured: old.measured } : {}),
  });
  s.profile = profile;
  if (s.goal && phase === 'maintain') s.goal.hold = Math.round(trend * 10) / 10;
  s.fuel.sig = '';
  freshFuel(); ctx.commit(); ctx.render();
  ctx.toast(`${planName(s.plan)}: ${n0(s.plan.macros.kcal)} kcal pe zi de azi.`, () => { s.plan = before.plan; s.profile = before.profile; s.goal = before.goal; s.fuel.sig = ''; freshFuel(); ctx.commit(); ctx.render(); });
}

const REFEED_OF: Record<string, RefeedCount> = { '0': 0, '1': 1, '2': 2 };

/** The refeed days the user wants; on automatic the app adds them when the diet asks for them (weekly.ts). */
function setRefeeds(v: string): void {
  const s = ctx.get();
  const plan = s.plan;
  if (!plan || plan.phase !== 'cut') return;
  const pick = REFEED_OF[v];
  const before = structuredClone(plan);
  if (pick == null) delete plan.refeedPick; else { plan.refeedPick = pick; plan.refeeds = pick; }
  if (pick == null && v === 'auto') plan.refeeds = 0;
  s.fuel.sig = '';
  freshFuel(); ctx.commit();
  // on automatic the rule decides again, today; it draws the screen itself when it changes something
  if (pick != null || !planAuto(true)) ctx.render();
  ctx.toast(pick == null ? 'Zilele de refeed le pune din nou aplicația.' : pick ? `${pick === 1 ? 'O zi' : 'Două zile'} de refeed pe săptămână, cu aceeași medie.` : 'Aceleași calorii în fiecare zi.', () => { s.plan = before; s.fuel.sig = ''; freshFuel(); ctx.commit(); ctx.render(); });
}

export function planHtml() {
  const s = ctx.get();
  const plan = s.plan!, p = s.profile!;
  const today = ctx.today();
  const m = plan.macros;
  const fromData = dataMaintenance();
  const lbm = lbmKg(p);
  const floor = kcalFloor(p.sex);
  const backup = s.backedUp ? `Ultimul backup: acum ${daysSince(s.backedUp, today)} zile.` : 'Niciun backup până acum.';
  return `${banner('settings', 'Plan', planName(plan))}
  <section class="card">
    <div class="stats"><div><b>${n0(m.kcal)}</b><span>kcal pe zi</span></div><div><b>${m.p}</b><span>g proteine</span></div><div><b>${exactCarbs(m)}</b><span>g carbo</span></div><div><b>${m.f}</b><span>g grăsimi</span></div></div>
    <div class="line"><span>Mențineri folosite</span><b>${nb(n0(plan.maintenance), 'kcal')}</b></div>
    ${surplusOf(plan) ? `<div class="line"><span>Surplus, ${planName(plan).toLowerCase()}</span><b>+${pct1(surplusOf(plan) * 100)}%</b></div>` : ''}
    ${fromData ? `<div class="line"><span>Mențineri din datele tale</span><b>${nb(n0(fromData), 'kcal')}</b></div>` : ''}
    <div class="line"><span>Metabolism bazal (Mifflin-St Jeor)</span><b>${nb(n0(bmrMifflin(p)), 'kcal')}</b></div>
    <div class="line"><span>Necesar prezis (× ${String(activityFactor(p)).replace('.', ',')} activitate${p.slow ? ', capătul de jos' : ''})</span><b>${nb(n0(predictedMaintenance(p)), 'kcal')}</b></div>
    <div class="line"><span>Masă slabă, estimată</span><b>${nb(n0(lbm), 'kg')}</b></div>
    <div class="line"><span>Proteine</span><b>${String(plan.phase === 'cut' ? PROTEIN_G_KG.deficit : PROTEIN_G_KG.fed).replace('.', ',')} g/kg × ${nb(n1(plan.proteinKg ?? p.weightKg), 'kg')}</b></div>
    ${highFat(p) ? '<p class="hint">Cu grăsime corporală mare, proteina se calculează pe greutatea țintă, nu pe cântar: aceeași masă slabă la 15% grăsime (25% la femei), sau ținta ta finală dacă e mai jos.</p>' : ''}
    <div class="line"><span>Fibre, după carbohidrați</span><b>${fiberFor(exactCarbs(m)).fiberMin}–${nb(fiberFor(exactCarbs(m)).fiberMax, 'g')}</b></div>
    <div class="line"><span>Grăsimi din calorii</span><b>${pct1(((m.f * 9) / m.kcal) * 100)}% (20–35%)</b></div>
    ${autoLines(p, plan)}
    ${s.rebuilt ? `<p class="coach">Planul a fost refăcut pe ${esc(dateRo(s.rebuilt))} pe motorul din <i>The Muscle Ladder</i>: mențineri din Tabelul 14.1, deficit de 10–20%, proteine din Tabelul 14.4, zile de refeed în loc de pauze. Menținerile măsurate din datele tale au rămas.</p>` : ''}
    ${plan.phase === 'cut' && cutSetup(p, plan.maintenance, plan.ratePct).floored ? `<p class="warn">Ținta a ajuns la limita minimă a aplicației, de ${nb(n0(floor), 'kcal')}. Dacă platoul continuă, aplicația trece singură la mențineri 4 săptămâni.</p>` : ''}
    ${fatTooLow(m) ? `<p class="warn">Grăsimile dau ${pct1(((m.f * 9) / m.kcal) * 100)}% din calorii, sub 20%.</p>` : ''}
    <button class="ghost wide" data-edit>Schimbă datele corpului</button></section>
  ${directionCard(p, plan)}
  ${bookCard(14, 7, 'Masă, slăbire, recompoziție: caloriile după obiectiv', 'plan')}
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
  <details class="card"><summary><b>Alimentele cu cele mai multe dovezi</b> <span class="hint">piața din România, 2026</span></summary>
    ${FOOD_RULES.map((r) => `<div class="line"><span><b>${r.title}</b><small>${r.body}</small></span><em>${r.certainty}</em></div>`).join('')}
    <h3>Nitrați înainte de antrenamentele grele (~${NITRATE_MG} mg, cu 2–3 ore înainte)</h3>
    ${NITRATE_FOODS.map((f) => `<div class="line"><span><b>${f.name}</b><small>${f.note}</small></span><em>${nitrateGrams(f.mgPer100)} g</em></div>`).join('')}
    <h3>Cât costă 30 g de proteină</h3>
    ${CHEAP_PROTEIN.map((f) => `<div class="line"><span><b>${f.name}</b><small>${f.note}</small></span><em>${f.cost}</em></div>`).join('')}
    <h3>Cât costă 100 g de carbohidrați</h3>
    ${CHEAP_CARBS.map((f) => `<div class="line"><span><b>${f.name}</b><small>${f.note}</small></span><em>${f.cost}</em></div>`).join('')}
    <p class="hint">Caloriile și macronutrienții rămân cei din planul tău: încărcarea cu carbohidrați și ziua-model din analiză sunt pentru sportivi de 70–80 kg la competiție, nu pentru slăbit.</p></details>
  <section class="card src"><h2>Surse</h2><p><b>Motorul planului</b> (din 23 decembrie 2026): <i>The Muscle Ladder</i> (Jeff Nippard, 2024), capitolele 3 și 14. Mențineri: Mifflin-St Jeor × multiplicatorii din Tabelul 14.1 (care includ deja antrenamentul), apoi corectate din datele tale, 1.100 kcal pe zi pentru fiecare kg pe săptămână. Deficit: 10–20% sub mențineri (Tabelul 14.2), la un ritm de 0,5–1% din greutate pe săptămână, judecat pe medii săptămânale. Proteine: Tabelul 14.4 (în deficit 1,8–2,7 g/kg, altfel 1,6–2,2 g/kg; pe greutatea țintă când grăsimea e mare). Grăsimi 20–35%, carbohidrații restul, fibrele după carbohidrați (Tabelul 14.6). Zile de refeed în locul pauzelor de dietă (Tabelul 14.3). Capitolele de nutriție, punct cu punct și cu toate tabelele, sunt în Setări → Cartea, pentru cine are codul.</p>
    <p>Restul: analiza dovezilor din decembrie 2026 adusă de tine (Hall 2015 și 2019, DIETFITS, MATADOR, ICECAP, Siedler 2023, Garthe 2011, Nedeltcheva 2010, Careau 2021, Tsang 2025, poziția ISSN 2026 și meta-analizele citate acolo): ritmul de 0,5–1% pe săptămână, pauzele de dietă, ieșirea direct la mențineri, carb cycling-ul, somnul, pașii, talia, masa liberă planificată și suplimentele. Alimentele: analiza alimentelor ergogenice de pe piața din România, decembrie 2026 (consensul CIO 2018, cadrul AIS, prețuri Wise, Farmacia Tei, Vegis). Metabolismul bazal: ecuația Mifflin-St Jeor.</p>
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
  const week = mfpWeek();
  const imported = Object.keys(s.days).filter((d) => s.days[d]!.some((m) => m.some(isMfp))).sort();
  const last = imported.at(-1);
  return `<section class="card"><h2>MyFitnessPal</h2>
    <p class="hint">Țintele săptămânii pentru Obiective în MyFitnessPal Premium, unde le setezi pe zile, în grame. Le actualizezi lunea sau când se schimbă planul.</p>
    ${week.map((x) => `<div class="line"><span>${esc(dayLong(x.date))}</span><b>${nb(n0(x.kcal), 'kcal')} · P ${x.p} · C ${x.c} · G ${x.f}</b></div>`).join('')}
    <div class="btns"><button class="ghost" data-mfp-copy>Copiază țintele</button></div>
    <h3>Ce mănânci în MyFitnessPal</h3>
    <p class="hint">În MyFitnessPal Premium: Reports → Export Data sau Export în ecranele Progress și Nutrition. Primești pe e-mail un ZIP; îl încarci aici întreg sau alegi fișierele CSV din el. Mesele intră în jurnal, iar cântăririle la greutate. Un import nou înlocuiește doar ce a pus importul de dinainte.</p>
    <div class="btns"><label class="primary file">Încarcă exportul<input type="file" id="mfp" accept=".zip,.csv,application/zip,text/csv" multiple></label></div>
    ${last ? `<div class="line"><span>Zile aduse din MyFitnessPal</span><b>${imported.length}, ultima ${esc(new Date(`${last}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' }))}</b></div>` : ''}
    <p class="hint">După trei săptămâni cu mâncare și cântăriri, aplicația își măsoară singură menținerile din datele tale și le folosește, la 4 săptămâni și la fiecare pauză de dietă.</p>
    ${fromData ? `<div class="line"><span>Mențineri din datele tale</span><b>${nb(n0(fromData), 'kcal')}</b></div>` : ''}
  </section>`;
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

export function setupHtml() {
  const s = ctx.get();
  const p = s.profile, pl = s.plan;
  const opt = (v: unknown, cur: unknown) => (v === cur ? 'selected' : '');
  return `<div class="setup"><span class="wolf" aria-hidden="true"></span><h1>NUTRIX</h1><p class="sub">Spune-ne cum arată corpul tău. Ritmul, pauzele, carb cycling-ul și faza le alege aplicația, iar cântarul și check-in-ul le corectează în fiecare săptămână.</p>
  <form id="sf">
    <div class="grid2"><label class="field">Sex<select name="sex"><option value="m" ${opt('m', p?.sex)}>Bărbat</option><option value="f" ${opt('f', p?.sex)}>Femeie</option></select></label>
    <label class="field">Vârstă<input name="age" type="number" inputmode="numeric" min="14" max="90" required value="${p?.age ?? ''}"></label>
    <label class="field">Înălțime, cm<input name="heightCm" type="number" inputmode="numeric" min="120" max="230" required value="${p?.heightCm ?? ''}"></label>
    <label class="field">Greutate, kg<input name="weightKg" type="text" inputmode="decimal" required value="${p ? n1(latestWeight()) : ''}"></label></div>
    <label class="field">Grăsime corporală, %. O estimare e suficientă.<input name="bf" type="text" inputmode="decimal" required value="${p?.bf != null ? String(p.bf).replace('.', ',') : ''}"></label>
    <label class="field">Activitate<select name="activity">${ACTIVITY.map(([v, l]) => `<option value="${v}" ${opt(v, nearestActivity(p?.activity ?? 1.35))}>${l}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" name="lifts" ${p?.lifts === false ? '' : 'checked'}> Fac antrenament cu greutăți, minimum 2 ore pe săptămână</label>
    <label class="check"><input type="checkbox" name="slow" ${p?.slow === false ? '' : 'checked'}> Am metabolismul lent: pornesc de la capătul de jos al multiplicatorului</label>
    <label class="field">Calorii de menținere știute din experiență, opțional<input name="maint" type="text" inputmode="numeric" value="${pl?.maintenance ?? ''}" placeholder="gol = calculate"></label>
    <p class="hint">Caloriile la care greutatea ta chiar stă pe loc bat orice formulă. Gol, le calculăm din Mifflin-St Jeor × multiplicatorul din <i>The Muscle Ladder</i>; după 3 săptămâni le măsoară aplicația din datele tale.</p>
    <div id="pv" class="preview big"></div>
    <button class="primary wide">${pl ? 'Salvează' : 'Creează planul'}</button>
    ${pl ? '<button type="button" class="ghost wide" data-cancel>Renunță</button>' : ''}
  </form></div>`;
}

/** A re-saved profile keeps the steps already applied: they came from the scale, not from the form. */
function keepAdjustments(plan: Plan): Plan {
  return { ...plan, macros: plan.adjustments.filter((a) => a.date >= (plan.measured ?? '')).reduce((m, a) => shiftCarbsFat(m, a.pct), plan.macros) };
}

const isSex = (v: unknown): v is Sex => v === 'm' || v === 'f';

function readSetup(form: HTMLFormElement) {
  const s = ctx.get();
  const d = new FormData(form);
  const n = (k: string) => parseNum(d.get(k));
  const sx = d.get('sex');
  const profile: Profile = { sex: isSex(sx) ? sx : 'm', age: n('age'), heightCm: n('heightCm'), weightKg: n('weightKg'), bf: n('bf'), activity: n('activity'), lifts: d.get('lifts') === 'on', slow: d.get('slow') === 'on' };
  const old = s.plan;
  const phase: Phase = old?.phase ?? (leanEnough(profile.sex, profile.bf) ? 'maintain' : 'cut');
  const maintenance = n('maint') || predictedMaintenance(profile);
  const plan = buildPlan(profile, {
    phase, ...(old?.gain ? { gain: old.gain } : {}), ...(old?.refeedPick == null ? {} : { refeedPick: old.refeedPick }), startDate: old?.startDate ?? ctx.today(), ratePct: currentPace()?.pct ?? autoRate(profile.sex, profile.bf), maintenance,
    breaks: AUTO_BREAKS, adjustments: old?.adjustments ?? [], refeeds: old?.refeeds ?? 0, goalKg: s.goal?.kg,
    ...(old?.extraBreaks ? { extraBreaks: old.extraBreaks } : {}), ...(old?.holdUntil ? { holdUntil: old.holdUntil } : {}), ...(old?.measured ? { measured: old.measured } : {}),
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
    const box = form.querySelector<HTMLElement>('#pv');
    if (!box) return;
    if (!valid(form)) { box.innerHTML = 'Completează datele ca să vezi cifrele.'; return; }
    const { profile, plan } = readSetup(form);
    const m = plan.macros;
    const ph = plan.phase;
    const setup = cutSetup(profile, plan.maintenance, plan.ratePct);
    box.innerHTML = `<b>${n0(m.kcal)}</b><span>kcal</span><span>${nb(m.p, 'g')} proteine</span><span>${nb(exactCarbs(m), 'g')} carbo</span><span>${nb(m.f, 'g')} grăsimi</span>
      <p>${planName(plan)}. Mențineri: ${nb(n0(plan.maintenance), 'kcal')}${ph === 'cut' ? `, ritm ${pct1(plan.ratePct)}%, deficit ${nb(n0(setup.deficit), 'kcal')} pe zi, −${nb(setup.weeklyKg.toLocaleString('ro-RO', { maximumFractionDigits: 2 }), 'kg')} pe săptămână` : ''}${plan.adjustments.length ? `, cu ${plan.adjustments.length} ajustări păstrate` : ''}.</p>
      ${setup.floored && ph === 'cut' ? '<p class="warn">Ritmul ar coborî sub limita minimă de calorii, așa că ținta a fost ridicată la limită.</p>' : ''}`;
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

export function planAction(el: HTMLElement): boolean {
  const s = ctx.get();
  const d = el.dataset;
  if (d['mfpCopy'] != null) {
    const text = mfpWeek().map((x) => x.line).join('\n');
    navigator.clipboard?.writeText(text).then(() => ctx.toast('Țintele săptămânii sunt copiate.'), () => ctx.toast('Copierea nu a mers; le găsești pe ecran.'));
    return true;
  }
  if (d['dir']) { setDirection(isGain(d['dir']) ? d['dir'] : undefined); return true; }
  if (d['refeed']) { setRefeeds(d['refeed']); return true; }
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
