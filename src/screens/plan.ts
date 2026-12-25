/* Planul meu (2026-12-20): the numbers and where they came from, the phase the app is in and why, the direction, and the
   setup form. The app runs the plan by itself (weekly.ts); the form only asks for the body. The link with the training
   app, MyFitnessPal and the backup are in data.ts. */
import { afterRender, ctx, de, esc, n0, n1, nb, parseAmount, parseNum } from '../app.ts';
import { exactCarbs } from '../logic/carbs.ts';
import {
  ACTIVITY, activityFactor, bmrMifflin, buildPlan, cutSetup, fiberFor, fatTooLow, GAIN, highFat, isGain, PROTEIN_G_KG, refeedKcal, isBreakWeek, kcalFloor, lbmKg, nearestActivity,
  planName, predictedMaintenance, stepped, surplusOf, type Gain, type Phase, type Plan, type Profile, type RefeedCount, type Sex,
} from '../logic/calc.ts';
import { AUTO_BREAKS, autoRate, estimateBf, leanEnough, REFEED_AFTER_WEEKS } from '../logic/auto.ts';
import { freshFuel, latestKg } from './state.ts';
import { back, bars4, colBars, dish, head, leadIn, listRow, meter, pcg, ring, sect, shortDate } from './parts.ts';
import { accountLoginHtml } from './account.ts';
import { photoHero } from './hero.ts';
import { ic } from './icons.ts';
import { haptic } from './motion.ts';
import { currentPace } from './extra.ts';
import { dataMaintenance, planAuto } from './weekly.ts';
import { afterSelection } from '../logic/goal.ts';
import { trendNow } from './show.ts';
import { bookCard } from './book.ts';
import { bodyFatRow, openBodyFat } from './bodyfat.ts';
import { LEVERS } from '../logic/evidence.ts';
import { CHEAP_CARBS, CHEAP_PROTEIN, FOOD_RULES, NITRATE_FOODS, nitrateGrams, NITRATE_MG } from '../logic/foodsci.ts';

const editing = { on: false };
export const isEditing = () => editing.on;

const pct1 = (v: number) => v.toLocaleString('ro-RO', { maximumFractionDigits: 2 });
const dateRo = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' });

/** Why the app is in this phase, in a sentence: the user does not choose it any more. */
function phaseLine(plan: Plan): string {
  if (plan.phase === 'cut') return isBreakWeek(plan, ctx.today()) ? 'Săptămâna asta e pauză de dietă: mănânci la mențineri, cu proteina din afara deficitului.' : 'Ești în deficit. Aplicația te scoate singură la mențineri când ajungi la țintă, înaintea selecției sau când deficitul ajunge la limita minimă.';
  if (plan.holdUntil && plan.holdUntil === afterSelection(ctx.get().goal)) return `La mențineri până după selecția ta: probele le dai cu glicogenul plin și forța întreagă, nu din deficit. Slăbirea reîncepe singură pe ${esc(dateRo(plan.holdUntil))}.`;
  if (plan.holdUntil) return `Pauză lungă la mențineri până pe ${esc(dateRo(plan.holdUntil))}: deficitul ajunsese la limita minimă. Apoi slăbirea reîncepe singură, de la menținerile măsurate.`;
  if (plan.gain) return `Ai ales ${GAIN[plan.gain].name.toLowerCase()}. ${GAIN[plan.gain].month ? 'Ritmul se judecă pe patru săptămâni, iar ajustările de ±5% vin singure.' : 'Greutatea trebuie să stea pe loc: dacă pleacă în sus sau în jos, ajustările de ±5% vin singure.'}`;
  return 'Ești la mențineri. Greutatea e ținută într-o bandă de ±1,5 kg; ajustările de ±5% vin singure.';
}

/** The pace the app chose, and the body fat it chose it from. */
function paceLines(p: Profile, plan: Plan): string {
  const bf = plan.origin ? estimateBf(plan.origin, latestKg()) : p.bf;
  const goal = currentPace();
  const fat = `<div class="line"><span>Grăsime estimată acum</span><b>${pct1(bf)}%</b></div>`;
  const breaks = plan.breaks ? `<div class="line"><span>Pauze de dietă</span><b>o săptămână din ${plan.breaks.on + 1}</b></div>` : '';
  const guide = `<div class="list">${bodyFatRow(p.sex, 'Două întrebări și o siluetă')}</div>`;
  if (plan.phase !== 'cut') return `${fat}${guide}`;
  return `${fat}<div class="line"><span>Ritm ales de aplicație</span><b>${pct1(plan.ratePct)}% pe săptămână</b></div>${breaks}
    <p class="hint">${goal ? 'Din data țintei finale, cel mult 1% pe săptămână.' : `Din grăsimea corporală: 1% cât e multă de pierdut, 0,75% la mijloc, 0,5% spre final, ca să păstrezi mușchii. Se schimbă singur pe măsură ce slăbești (acum ar fi ${pct1(autoRate(p.sex, bf))}%).`}</p>${guide}`;
}

const WEEK = ['L', 'Ma', 'Mi', 'J', 'V', 'S', 'D'];
/** Table 14.3: how many refeeds, which days, and what they cost the other days. */
function refeedCard(p: Profile, plan: Plan): string {
  if (plan.phase !== 'cut' || plan.breaks) return '';
  const n = plan.refeeds ?? 0;
  const pick = `<div class="seg" role="group" aria-label="Zile de refeed pe săptămână">${REFEEDS.map(([k, l]) => `<button data-refeed="${k}" class="${k === (plan.refeedPick == null ? 'auto' : String(plan.refeedPick)) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const r = refeedKcal(plan.macros.kcal, plan.maintenance, n === 2 ? 2 : 1, kcalFloor(p.sex));
  const on = (i: number) => i >= 7 - n;
  const text = n
    ? `${n === 1 ? 'Duminica' : 'Sâmbăta și duminica'} ai ${nb(n0(r.on), 'kcal')}, în celelalte zile ${nb(n0(r.off), 'kcal')}. Media săptămânii rămâne ${nb(n0(plan.macros.kcal), 'kcal')}: în zilele de refeed cresc doar carbohidrații.`
    : plan.refeedPick === 0 ? 'Aceleași calorii în fiecare zi. Pentru unii merge mai bine așa.'
    : `Prima vine singură după ${REFEED_AFTER_WEEKS} săptămâni de deficit, sau mai devreme dacă în check-in foamea, energia sau dispoziția sunt la 3 din 10 sau mai jos. Când ești slab, vin două.`;
  const days = WEEK.map((label, i) => ({ label, v: n ? (on(i) ? r.on : r.off) : plan.macros.kcal, text: n && on(i) ? n0(r.on) : '', on: n > 0 && on(i) }));
  const say = n ? `luni–duminică, ${n === 1 ? 'duminica' : 'sâmbăta și duminica'} mai mult` : 'aceleași în fiecare zi';
  return `<h3>Zile de refeed</h3>
    ${colBars('rf', days, { max: Math.max(plan.maintenance, ...days.map((x) => x.v)) * 1.3, name: 'Caloriile săptămânii', ref: { v: plan.maintenance, text: 'mențineri' }, cls: 'low', say })}
    ${pick}<p class="hint">${text}</p>`;
}

const REFEEDS: [string, string][] = [['auto', 'Automat'], ['0', 'Fără'], ['1', 'Una'], ['2', 'Două']];
const DIRECTIONS: [string, string][] = [['auto', 'Automat'], ...(['recomp', 'lean', 'bulk'] as const).map((g): [string, string] => [g, GAIN[g].name])];
/** Body fat from which a surplus is questioned: there is still fat to lose first. */
const MUCH_FAT: Record<Sex, number> = { m: 20, f: 30 };

/** Where the maintenance stands on the bar of a choice, and how far each choice goes on it: which side of it counts, not
 *  the scale. */
const AT_MAINTENANCE = 0.6;
const LEVEL: Record<string, number> = { auto: 0.42, recomp: AT_MAINTENANCE, lean: 0.76, bulk: 0.94 };
const SHORTLY: Record<string, string> = { auto: 'Aplicația alege', recomp: 'La mențineri', lean: 'Cu 5–10% peste', bulk: 'Cu 10–20% peste' };

/** Cut, recomp or bulk (ch. 3 and Table 14.2). The app runs the cut and the maintenance; the others are the user's choice. */
function directionCard(p: Profile, plan: Plan): string {
  const kg = latestKg();
  const bf = plan.origin ? estimateBf(plan.origin, kg) : p.bf;
  const g = plan.gain ? GAIN[plan.gain] : null;
  const range = (from: number, to: number) => `${n0(plan.maintenance * (1 + from))}–${nb(n0(plan.maintenance * (1 + to)), 'kcal')}`;
  const text = !g ? 'Slăbire cu 10–20% sub mențineri până la ținta ta, apoi menținere. Trecerea o face aplicația.'
    : !g.month ? 'Calorii la menținere și multe proteine: greutatea stă, compoziția se schimbă. E realistă mai ales la început și când ai multă grăsime de dat jos.'
    : `Surplus de ${plan.gain === 'lean' ? `5–10%, adică ${range(0.05, 0.1)}` : `10–20%, adică ${range(0.1, 0.2)}`}. Greutatea ar trebui să urce cu ${pct1(g.month[0])}–${pct1(g.month[1])}% pe lună, adică ${pct1((kg * g.month[0]) / 100)}–${nb(pct1((kg * g.month[1]) / 100), 'kg')}.`;
  const warn = g?.month && bf >= MUCH_FAT[p.sex] ? `<p class="warn">Ai în jur de ${pct1(bf)}% grăsime. Un surplus acum pune și grăsime peste cea pe care o vei da jos după; slăbirea sau recompoziția sunt drumul mai scurt.</p>` : '';
  const now = plan.gain ?? 'auto';
  return `${sect('Direcția')}<div class="dirs">${DIRECTIONS.map(([k, l]) => `<button data-dir="${k}" class="${k === now ? 'on' : ''}" aria-pressed="${k === now}">${meter(`dir-${k}`, LEVEL[k] ?? AT_MAINTENANCE, '', AT_MAINTENANCE)}<span><b>${l}</b><small>${SHORTLY[k] ?? ''}</small></span></button>`).join('')}</div>
    <p class="hint">${text} Liniuța de pe bară e menținerea.</p>${warn}`;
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
  if (pick != null || !planAuto('asked')) ctx.render();
  ctx.toast(pick == null ? 'Zilele de refeed le pune din nou aplicația.' : pick ? `${pick === 1 ? 'O zi' : 'Două zile'} de refeed pe săptămână, cu aceeași medie.` : 'Aceleași calorii în fiecare zi.', () => { s.plan = before; s.fuel.sig = ''; freshFuel(); ctx.commit(); ctx.render(); });
}

/** The day's calories against the maintenance and the resting metabolism: three bars on one scale. */
function planScale(p: Profile, plan: Plan, fromData: boolean): string {
  const target = plan.macros.kcal, m = plan.maintenance, base = bmrMifflin(p), top = Math.max(target, m);
  const diff = target / m - 1, near = Math.abs(diff) < 0.015;
  const marks = [
    { v: m, text: near ? 'Ținta ta, la mențineri' : `Mențineri, ${fromData ? 'din datele tale' : 'din formulă'}`, cls: near ? 'me' : '' },
    ...(near ? [] : [{ v: target, text: `Ținta ta, cu ${n0(Math.abs(diff) * 100)}% ${diff < 0 ? 'sub' : 'peste'}`, cls: 'me' }]),
    { v: base, text: 'Metabolismul bazal', cls: '' },
  ].sort((a, b) => b.v - a.v);
  return `<ul class="rows3 chart-box">${marks.map((x, i) => `<li class="${x.cls}"><p><span>${x.text}</span><span><b>${n0(x.v)}</b> kcal</span></p>${meter(`plan-s${i}`, x.v / top)}</li>`).join('')}</ul>`;
}

/** What the day's calories are made of. */
function splitBar(m: Plan['macros']): string {
  const c = exactCarbs(m), part = [['p', m.p * 4, m.p, 'proteine'], ['c', c * 4, c, 'carbohidrați'], ['f', m.f * 9, m.f, 'grăsimi']] as const;
  const all = part.reduce((a, x) => a + x[1], 0) || 1;
  return `<div class="msplit chart-box" aria-hidden="true">${part.map(([k, v]) => `<i class="${k}" style="flex:${v.toFixed(0)}"></i>`).join('')}</div>
    <div class="facts split-f">${part.map(([k, v, g, name]) => `<div><b>${nb(n0(g), 'g')}</b><small><i class="${k}"></i>${name}, ${n0((v / all) * 100)}%</small></div>`).join('')}</div>`;
}

const evidence = (list: readonly { title: string; body: string; certainty: string }[], ranked = false) => `<${ranked ? 'ol' : 'ul'} class="notes">${list.map((x, i) => `<li><h3>${ranked ? `${i + 1}. ` : ''}${x.title}</h3><p>${x.body}</p><p class="hint">Dovezi: ${x.certainty.toLowerCase()}.</p></li>`).join('')}</${ranked ? 'ol' : 'ul'}>`;
const priced = (list: readonly { name: string; note: string; cost: string }[]) => list.map((f) => dish(f.name, f.note, f.cost)).join('');

export function planHtml() {
  const s = ctx.get(), plan = s.plan, p = s.profile;
  if (!plan || !p) return '';
  const m = plan.macros, fiber = fiberFor(exactCarbs(m)), fromData = dataMaintenance();
  const fatPct = n0(((m.f * 9) / m.kcal) * 100);
  const lines: [string, string][] = [
    ['Metabolism bazal (Mifflin-St Jeor)', nb(n0(bmrMifflin(p)), 'kcal')],
    [`Prezis: înmulțit cu ${pct1(activityFactor(p))}${p.slow ? ', capătul de jos' : ''}`, nb(n0(predictedMaintenance(p)), 'kcal')],
    ...(fromData ? [['Mențineri din datele tale', nb(n0(fromData), 'kcal')] satisfies [string, string]] : []),
    ['Mențineri folosite', nb(n0(plan.maintenance), 'kcal')],
    ...(surplusOf(plan) ? [[`Surplus, ${planName(plan).toLowerCase()}`, `+${pct1(surplusOf(plan) * 100)}%`] satisfies [string, string]] : []),
    ['Masă slabă, estimată', nb(n0(lbmKg(p)), 'kg')],
    ['Proteine', `${pct1(plan.phase === 'cut' ? PROTEIN_G_KG.deficit : PROTEIN_G_KG.fed)} g × ${nb(n1(plan.proteinKg ?? p.weightKg), 'kg')}`],
    ['Fibre, după carbohidrați', `${fiber.fiberMin}–${nb(fiber.fiberMax, 'g')}`],
    ['Grăsimi, din calorii', `${fatPct}%, între 20 și 35%`],
  ];
  return `${head('Planul meu', `${planName(plan)}. Aplicația îl ține la zi.`)}
  <p class="big"><b data-count="plan-k" data-to="${Math.round(m.kcal)}">${n0(m.kcal)}</b>kcal pe zi</p>
  ${splitBar(m)}
  ${planScale(p, plan, fromData != null || plan.measured != null)}
  ${plan.phase === 'cut' && cutSetup(p, plan.maintenance, plan.ratePct).floored ? `<p class="warn">Ținta a ajuns la limita minimă a aplicației, de ${nb(n0(kcalFloor(p.sex)), 'kcal')}. Dacă platoul continuă, aplicația trece singură la mențineri 4 săptămâni.</p>` : ''}
  ${fatTooLow(m) ? `<p class="warn">Grăsimile dau ${fatPct}% din calorii, sub 20%.</p>` : ''}
  <div class="list"><details class="sub calc" data-keep="plan-calc"><summary>${leadIn(ic('table'))}<span><b>Toate calculele</b><small>De unde vine fiecare cifră</small></span></summary>${lines.map(([a, b]) => `<div class="line"><span>${a}</span><b>${b}</b></div>`).join('')}
    ${highFat(p) ? '<p class="hint">Cu grăsime corporală mare, proteina se calculează pe greutatea țintă, nu pe cântar: aceeași masă slabă la 15% grăsime (25% la femei), sau ținta ta finală dacă e mai jos.</p>' : ''}</details>
  ${listRow('data-edit', 'Datele corpului', `${p.age} ${de(p.age)}ani, ${p.heightCm} cm, ${n1(latestKg())} kg`, ic('edit'))}</div>
  ${sect('Cum merge acum')}
  <p class="coach">${phaseLine(plan)}</p>
  ${s.rebuilt ? `<p class="hint">Planul a fost refăcut pe ${esc(dateRo(s.rebuilt))} pe motorul din <i>The Muscle Ladder</i>: mențineri din Tabelul 14.1, deficit de 10–20%, proteine din Tabelul 14.4, zile de refeed în loc de pauze. Menținerile măsurate din datele tale au rămas.</p>` : ''}
  ${paceLines(p, plan)}
  ${refeedCard(p, plan)}
  ${directionCard(p, plan)}
  ${bookCard(14, 7, 'Masă, slăbire, recompoziție: caloriile după obiectiv', 'plan')}
  ${sect('De ce așa')}
  <div class="folds">
    ${plan.adjustments.length ? `<details class="sub"><summary><b>Ajustări</b><small>${plan.adjustments.length} până acum</small></summary><ul class="adj">${[...plan.adjustments].reverse().map((a) => `<li><time datetime="${esc(a.date)}">${esc(shortDate(a.date))}</time><span>${esc(a.note)}${a.pct ? `<small>${a.pct > 0 ? '+' : '−'}${pct1(Math.abs(a.pct))}%</small>` : ''}</span><b>${nb(n0(a.to), 'kcal')}</b></li>`).join('')}</ul></details>` : ''}
    <details class="sub"><summary><b>Ce contează cel mai mult</b><small>în ordinea dovezilor</small></summary>
      ${evidence(LEVERS.map((l) => ({ title: l.name, body: l.effect, certainty: l.certainty })), true)}
      <p class="hint">Peste toate stau medicamentele cu incretine (semaglutidă, tirzepatidă), doar cu medicul: le găsești în Setări, la Peptide. Raportul dintre carbohidrați și grăsimi aproape nu contează: în studiul DIETFITS, cu 609 oameni, diferența între low-carb și low-fat a fost de 0,7 kg într-un an, iar între oameni din același grup, de la −30 la +10 kg. Contează să-l poți ține.</p></details>
    <details class="sub"><summary><b>Alimentele cu cele mai multe dovezi</b><small>în magazinele de aici</small></summary>
      ${evidence(FOOD_RULES)}
      <h3>Nitrați înainte de antrenamentele grele</h3><p class="hint">Cam ${NITRATE_MG} mg, cu 2–3 ore înainte. Oricare dintre ele:</p>
      <div class="recs">${NITRATE_FOODS.map((f) => dish(f.name, f.note, nb(nitrateGrams(f.mgPer100), 'g'))).join('')}</div>
      <h3>Cât costă 30 g de proteină</h3><div class="recs">${priced(CHEAP_PROTEIN)}</div>
      <h3>Cât costă 100 g de carbohidrați</h3><div class="recs">${priced(CHEAP_CARBS)}</div>
      <p class="hint">Caloriile și macronutrienții rămân cei din planul tău: încărcarea cu carbohidrați și ziua-model din analiză sunt pentru sportivi de 70–80 kg la competiție, nu pentru slăbit.</p></details>
    <details class="sub src"><summary><b>Surse</b></summary><p><b>Motorul planului</b> (din 23 decembrie 2026): <i>The Muscle Ladder</i> (Jeff Nippard, 2024), capitolele 3 și 14. Mențineri: Mifflin-St Jeor înmulțit cu Tabelul 14.1 (care include deja antrenamentul), apoi corectate din datele tale, 1.100 kcal pe zi pentru fiecare kg pe săptămână. Deficit: 10–20% sub mențineri (Tabelul 14.2), la un ritm de 0,5–1% din greutate pe săptămână, judecat pe medii săptămânale. Proteine: Tabelul 14.4 (în deficit 1,8–2,7 g pe kg, altfel 1,6–2,2 g; pe greutatea țintă când grăsimea e mare). Grăsimi 20–35%, carbohidrații restul, fibrele după carbohidrați (Tabelul 14.6). Zile de refeed în locul pauzelor de dietă (Tabelul 14.3). Capitolele de nutriție, punct cu punct și cu toate tabelele, sunt în Setări, la The Muscle Ladder, pentru cine are codul.</p>
      <p>Restul: analiza dovezilor din decembrie 2026 adusă de tine (Hall 2015 și 2019, DIETFITS, MATADOR, ICECAP, Siedler 2023, Garthe 2011, Nedeltcheva 2010, Careau 2021, Tsang 2025, poziția ISSN 2026 și meta-analizele citate acolo): ritmul de 0,5–1% pe săptămână, pauzele de dietă, ieșirea direct la mențineri, carb cycling-ul, somnul, pașii, talia, masa liberă planificată și suplimentele. Alimentele: analiza alimentelor ergogenice de pe piața din România, decembrie 2026 (consensul CIO 2018, cadrul AIS, prețuri Wise, Farmacia Tei, Vegis).</p>
      <p>Alimente: USDA FoodData Central (domeniu public) și Max Rubner-Institut (2025), Bundeslebensmittelschlüssel (BLS) 4.0, Karlsruhe, DOI 10.25826/Data20251217-134202-0 (CC BY 4.0), cu nume traduse în română. Mâncărurile românești sunt calculate de aplicație din rețete de casă, cu valorile BLS ale ingredientelor. Produse de marcă: USDA și © contribuitorii Open Food Facts (ODbL), comparate cu pozele etichetelor. Restaurante, din declarațiile lor nutriționale: Splendid Chicken (SC Danadi SRL), KFC, Dabo Doner (dabodoner.ro), Starbucks, Mesopotamia, Spartan și Rompetrol; brutăria Lidl: etichetele din magazin, preluate de eatntrack.ro.</p>
      <p>Limita minimă de calorii (1.200 sau 1.500 kcal) e o protecție a aplicației. Nu înlocuiește un medic sau un dietetician.</p></details>
  </div>`;
}

/** An activity of the list as its name and what it means. */
const splitName = (l: string): [string, string] => { const at = l.indexOf(': '); return at < 0 ? [l, ''] : [l.slice(0, at), l.slice(at + 2)]; };

/** The body's data. The first time it is the whole app; later it opens from Planul meu. */
export function setupHtml() {
  const s = ctx.get();
  const p = s.profile, pl = s.plan, first = !pl;
  const now = nearestActivity(p?.activity ?? 1.35);
  const about = 'Ritmul, zilele cu mai mulți carbohidrați și faza le alege aplicația, iar cântarul și check-in-ul le corectează în fiecare săptămână.';
  const num = (name: string, label: string, unit: string, attrs: string, value: string) => `<label class="numf"><span>${label}</span><i><input name="${name}" required ${attrs} value="${value}" placeholder="0">${unit}</i></label>`;
  return `${first ? photoHero({ photo: 'lunch', pos: '50% 0%', title: 'Nutrix', sub: `Spune cum arată corpul tău acum. ${about}` }) : `${back('Planul meu', 'data-cancel')}${head('Datele corpului', about)}`}
  <form id="sf" class="setup">
    <fieldset class="pick5"><legend>Sex</legend><div><label><input type="radio" name="sex" value="m" ${p?.sex === 'f' ? '' : 'checked'}><span>Bărbat</span></label><label><input type="radio" name="sex" value="f" ${p?.sex === 'f' ? 'checked' : ''}><span>Femeie</span></label></div></fieldset>
    <div class="nums">
      ${num('age', 'Vârstă', 'ani', 'type="number" inputmode="numeric" min="14" max="90"', String(p?.age ?? ''))}
      ${num('heightCm', 'Înălțime', 'cm', 'type="number" inputmode="numeric" min="120" max="230"', String(p?.heightCm ?? ''))}
      ${num('weightKg', 'Greutate', 'kg', 'type="text" inputmode="decimal"', p ? n1(latestKg()) : '')}
      ${num('bf', 'Grăsime', '%', 'type="text" inputmode="decimal"', p?.bf != null ? pct1(p.bf) : '')}
    </div>
    <div class="list">${bodyFatRow(p?.sex ?? 'm', 'Pentru plan e de ajuns o estimare')}</div>
    <fieldset class="acts"><legend>Cum arată o zi obișnuită</legend><div class="act-l">${ACTIVITY.map(([v, l], i) => { const [name, what] = splitName(l); return `<label><input type="radio" name="activity" value="${v}" ${v === now ? 'checked' : ''}>${bars4(i + 1)}<span><b>${name}</b><small>${what}</small></span></label>`; }).join('')}</div></fieldset>
    <label class="switch"><input type="checkbox" name="lifts" ${p?.lifts === false ? '' : 'checked'}><i aria-hidden="true"></i><span>Fac antrenament cu greutăți<small>Minimum 2 ore pe săptămână.</small></span></label>
    <label class="switch"><input type="checkbox" name="slow" ${p?.slow === false ? '' : 'checked'}><i aria-hidden="true"></i><span>Am metabolismul lent<small>Pornesc de la capătul de jos al multiplicatorului.</small></span></label>
    <label class="field">Calorii de menținere știute din experiență, opțional<input name="maint" type="text" inputmode="numeric" value="${pl?.maintenance ?? ''}" placeholder="gol = calculate"></label>
    <p class="hint">Caloriile la care greutatea ta chiar stă pe loc bat orice formulă. Lăsat gol, le calculez după <i>The Muscle Ladder</i>, iar după 3 săptămâni le măsor din datele tale.</p>
    <div id="pvt"></div>
    <div class="pvbar"><div id="pv"></div><button class="primary wide">${pl ? 'Salvează' : 'Creează planul'}</button></div>
  </form>
  ${first ? `<div class="folds">${accountLoginHtml()}<details class="sub"><summary><b>Ai deja date?</b></summary><p class="hint">Încarcă un backup NUTRIX și îți revin mesele, cântăririle și planul.</p><label class="ghost file wide">Încarcă backup<input type="file" id="imp" accept="application/json"></label></details></div>` : ''}`;
}

/** A re-saved profile keeps the steps already applied: they came from the scale, not from the form. */
function keepAdjustments(plan: Plan, sex: Sex): Plan {
  return { ...plan, macros: stepped(plan.macros, plan.adjustments, plan.measured ?? '', kcalFloor(sex)) };
}

const isSex = (v: unknown): v is Sex => v === 'm' || v === 'f';

function readSetup(form: HTMLFormElement) {
  const d = new FormData(form);
  const n = (k: string) => parseNum(d.get(k));
  const sx = d.get('sex');
  const profile: Profile = { sex: isSex(sx) ? sx : 'm', age: n('age'), heightCm: n('heightCm'), weightKg: n('weightKg'), bf: n('bf'), activity: n('activity'), lifts: d.get('lifts') === 'on', slow: d.get('slow') === 'on' };
  return { profile, plan: planFor(profile, parseAmount(d.get('maint')) || predictedMaintenance(profile)) };
}

/** The plan for these data of the body: what the user chose and what the app has already applied stay. */
function planFor(profile: Profile, maintenance: number): Plan {
  const s = ctx.get(), old = s.plan;
  const phase: Phase = old?.phase ?? (leanEnough(profile.sex, profile.bf) ? 'maintain' : 'cut');
  return keepAdjustments(buildPlan(profile, {
    phase, ...(old?.gain ? { gain: old.gain } : {}), ...(old?.refeedPick == null ? {} : { refeedPick: old.refeedPick }), startDate: old?.startDate ?? ctx.today(), ratePct: currentPace()?.pct ?? autoRate(profile.sex, profile.bf), maintenance,
    breaks: AUTO_BREAKS, adjustments: old?.adjustments ?? [], refeeds: old?.refeeds ?? 0, goalKg: s.goal?.kg,
    ...(old?.extraBreaks ? { extraBreaks: old.extraBreaks } : {}), ...(old?.holdUntil ? { holdUntil: old.holdUntil } : {}), ...(old?.measured ? { measured: old.measured } : {}),
  }), profile.sex);
}

/** The body fat from the guide: noted among the measurements, and the plan counts from it and from today's weight. */
function setBodyFat(bf: number): void {
  const s = ctx.get(), old = s.plan, who = s.profile, today = ctx.today();
  if (!old || !who) return;
  const measures = s.measures;
  s.profile = { ...who, weightKg: latestKg(), bf };
  s.plan = planFor(s.profile, old.maintenance);
  s.measures = [...measures.filter((m) => m.date !== today), { ...measures.find((m) => m.date === today), date: today, bf }];
  s.fuel.sig = '';
  const redraw = () => { freshFuel(); ctx.commit(); ctx.render(); };
  redraw();
  const kcal = n0(s.plan.macros.kcal);
  ctx.toast(`Grăsime notată: ${bf}%. Ținta ${kcal === n0(old.macros.kcal) ? 'rămâne' : 'e acum'} ${kcal} kcal pe zi.`, () => { s.profile = who; s.plan = old; s.measures = measures; s.fuel.sig = ''; redraw(); });
}

/** The guide, from the form (it fills the field) or from anywhere else (it changes the plan). */
function askBodyFat(): void {
  const form = document.querySelector<HTMLFormElement>('#sf'), field = form?.querySelector<HTMLInputElement>('input[name="bf"]');
  if (form && field) {
    const sex = new FormData(form).get('sex'), now = parseNum(field.value);
    openBodyFat({ sex: isSex(sex) ? sex : 'm', now: null, ...(now > 0 ? { at: now } : {}), use: (bf) => { field.value = String(bf); field.dispatchEvent(new Event('input', { bubbles: true })); } });
    return;
  }
  const { profile, plan } = ctx.get();
  if (!profile || !plan) return;
  openBodyFat({ sex: profile.sex, now: plan.origin ? estimateBf(plan.origin, latestKg()) : profile.bf, use: setBodyFat });
}

/** What does not look right in the form, in words; '' when a plan can be made from it. */
function wrong(form: HTMLFormElement): string {
  const d = new FormData(form);
  const kg = parseNum(d.get('weightKg')), bf = parseNum(d.get('bf')), known = String(d.get('maint') ?? '').trim();
  if (!form.checkValidity()) return 'Verifică vârsta și înălțimea.';
  if (!(kg >= 35 && kg <= 300)) return 'Verifică greutatea, în kilograme.';
  if (!(bf >= 5 && bf <= 60)) return 'Verifică grăsimea corporală: între 5 și 60%.';
  const maintenance = parseAmount(known);
  return known && !(maintenance >= 1000 && maintenance <= 7000) ? 'Caloriile de menținere știute sunt între 1.000 și 7.000. Fără ele, lasă câmpul gol.' : '';
}

const ASKED = ['age', 'heightCm', 'weightKg', 'bf'];

export function setupBind() {
  const form = document.querySelector<HTMLFormElement>('#sf');
  const bar = form?.querySelector<HTMLElement>('#pv'), text = form?.querySelector<HTMLElement>('#pvt');
  if (!form || !bar || !text) return;
  let ready = false;
  const paint = (first = false) => {
    // until every number is in, the ring shows how many are
    const say = wrong(form);
    if (say) {
      const d = new FormData(form), done = ASKED.filter((k) => parseNum(d.get(k)) > 0).length;
      bar.innerHTML = `${ring('pv-g', done / ASKED.length, false)}<p>${done === ASKED.length ? say : 'Planul apare după ce completezi cele patru numere.'}</p>`;
      text.innerHTML = '';
      ready = false;
      afterRender(bar, first);
      return;
    }
    const { profile, plan } = readSetup(form), m = plan.macros;
    bar.innerHTML = `${ring('pv-g', 1, true)}<p><b data-count="pv-k" data-to="${Math.round(m.kcal)}">${n0(m.kcal)}</b> kcal pe zi${pcg({ p: m.p, c: exactCarbs(m), f: m.f })}</p>`;
    const cut = plan.phase === 'cut' ? cutSetup(profile, plan.maintenance, plan.ratePct) : null;
    text.innerHTML = `<p class="coach">${planName(plan)}${cut ? `: cu ${nb(n0(cut.deficit), 'kcal')} pe zi sub menținerile de ${nb(n0(plan.maintenance), 'kcal')}, cam ${nb(pct1(cut.weeklyKg), 'kg')} mai puțin pe săptămână.` : `, la ${nb(n0(plan.maintenance), 'kcal')} mențineri.`}</p>
      ${plan.adjustments.length ? `<p class="hint">${plan.adjustments.length === 1 ? 'Ajustarea făcută până acum rămâne.' : `Cele ${plan.adjustments.length} ${de(plan.adjustments.length)}ajustări făcute până acum rămân.`}</p>` : ''}
      ${cut?.floored ? '<p class="warn">Ritmul ar coborî sub limita minimă de calorii, așa că ținta a fost ridicată la limită.</p>' : ''}`;
    afterRender(bar, first || !ready);
    ready = true;
  };
  form.addEventListener('input', () => paint());
  paint(true);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const say = wrong(form);
    if (say) { ctx.toast(say); return; }
    const s = ctx.get(), known = s.profile && Object.keys(s.weights).length ? latestKg() : null;
    const { profile, plan } = readSetup(form);
    s.profile = profile; s.plan = plan;
    delete s.rebuilt;
    // a weight left as it was is not a weighing of today; the field shows one decimal
    if (known == null || Math.abs(profile.weightKg - known) > 0.06) s.weights[ctx.today()] = profile.weightKg;
    s.fuel.sig = '';
    editing.on = false; ctx.fresh = true; ctx.commit(); ctx.render(); scrollTo(0, 0);
    haptic('success');
    void navigator.storage?.persist?.();
  });
}

export function planAction(el: HTMLElement): boolean {
  const d = el.dataset;
  if (d['bfopen'] != null) { askBodyFat(); return true; }
  if (d['dir']) { setDirection(isGain(d['dir']) ? d['dir'] : undefined); return true; }
  if (d['refeed']) { setRefeeds(d['refeed']); return true; }
  if (d['edit'] != null) { editing.on = true; ctx.fresh = true; ctx.render(); scrollTo(0, 0); return true; }
  if (d['cancel'] != null) { editing.on = false; ctx.fresh = true; ctx.render(); scrollTo(0, 0); return true; }
  return false;
}
